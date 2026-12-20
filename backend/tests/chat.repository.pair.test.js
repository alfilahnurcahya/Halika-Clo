import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

const databaseUrl = new URL('../src/config/database.js', import.meta.url).href;
const repositoryUrl = new URL('../src/repositories/chat.repository.js', import.meta.url).href;
const state = { client: null };

mock.module(databaseUrl, {
  namedExports: { getPrismaClient: () => state.client },
});

const repository = await import(repositoryUrl);

const sessionId = '11111111-1111-4111-8111-111111111111';
const productId = '22222222-2222-4222-8222-222222222222';
const variantId = '33333333-3333-4333-8333-333333333333';

function makeClient({ expiresAt = null, productExists = true, variantExists = true, failAssistant = false } = {}) {
  const state = { messages: [], sessionUpdates: 0 };
  const tx = {
    $queryRaw: async () => [{ id: sessionId, expiresAt }],
    product: { findUnique: async () => (productExists ? { id: productId } : null) },
    productVariant: { findFirst: async () => (variantExists ? { id: variantId } : null) },
    chatSession: { update: async () => { state.sessionUpdates += 1; } },
    chatMessage: {
      create: async ({ data }) => {
        if (failAssistant && data.role === 'ASSISTANT') throw new Error('simulated assistant insert failure');
        const message = { ...data, id: `message-${state.messages.length + 1}` };
        state.messages.push(message);
        return message;
      },
    },
  };
  const client = {
    $transaction: async (callback) => {
      const before = structuredClone(state);
      try {
        return await callback(tx);
      } catch (error) {
        state.messages = before.messages;
        state.sessionUpdates = before.sessionUpdates;
        throw error;
      }
    },
  };
  return { client, state };
}

function pair(overrides = {}) {
  const userMessage = {
    sessionId,
    role: 'USER',
    content: 'Apakah stok masih ada?',
    productId,
    variantId,
    groups: null,
    ...overrides.userMessage,
  };
  const assistantMessage = {
    sessionId,
    role: 'ASSISTANT',
    content: 'Stok tersedia.',
    ...overrides.assistantMessage,
  };
  return { userMessage, assistantMessage };
}

test('stores USER and ASSISTANT messages in one transaction and touches the session once', async () => {
  const fake = makeClient();
  state.client = fake.client;

  const result = await repository.createChatMessagePair(pair());

  assert.equal(result.userMessage.role, 'USER');
  assert.equal(result.assistantMessage.role, 'ASSISTANT');
  assert.equal(fake.state.messages.length, 2);
  assert.equal(fake.state.sessionUpdates, 1);
});

test('rolls back USER and session update if ASSISTANT insertion fails', async () => {
  const fake = makeClient({ failAssistant: true });
  state.client = fake.client;

  await assert.rejects(repository.createChatMessagePair(pair()), /simulated assistant insert failure/);
  assert.deepEqual(fake.state.messages, []);
  assert.equal(fake.state.sessionUpdates, 0);
});

test('rejects an expired session without storing either message', async () => {
  const fake = makeClient({ expiresAt: new Date(Date.now() - 1000) });
  state.client = fake.client;

  const result = await repository.createChatMessagePair(pair());

  assert.equal(result.error, 'session-expired');
  assert.deepEqual(fake.state.messages, []);
  assert.equal(fake.state.sessionUpdates, 0);
});

test('rejects an invalid product-variant relationship before either insert', async () => {
  const fake = makeClient({ variantExists: false });
  state.client = fake.client;

  const result = await repository.createChatMessagePair(pair());

  assert.equal(result.error, 'product-variant-not-found');
  assert.deepEqual(fake.state.messages, []);
  assert.equal(fake.state.sessionUpdates, 0);
});
