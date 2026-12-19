import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

const repositoryUrl = new URL('../src/repositories/chat.repository.js', import.meta.url).href;
const aiClientUrl = new URL('../src/services/ai-service.client.js', import.meta.url).href;
const catalogUrl = new URL('../src/services/ai-catalog.service.js', import.meta.url).href;
const serviceUrl = new URL('../src/services/chat.service.js', import.meta.url).href;

const sessionId = '11111111-1111-4111-8111-111111111111';
const productId = '22222222-2222-4222-8222-222222222222';
const variantId = '33333333-3333-4333-8333-333333333333';
const secondVariantId = '44444444-4444-4444-8444-444444444444';
let userMessageCount = 0;
const firstMessageFlags = [];
const responseTimes = [];
let analysisResponse;

mock.module(repositoryUrl, {
  namedExports: {
    findChatSessionById: async () => ({ id: sessionId, expiresAt: null }),
    countUserMessages: async () => userMessageCount,
    createChatMessagePair: async ({ userMessage }) => {
      userMessageCount += 1;
      responseTimes.push(userMessage.responseTimeMs);
      return { userMessage: {}, assistantMessage: {} };
    },
    createChatSession: async () => ({}),
    createChatMessage: async () => ({}),
    findChatMessages: async () => ({ items: [], total: 0 }),
  },
});

mock.module(aiClientUrl, {
  namedExports: {
    analyzeMessage: async () => analysisResponse,
    generateAnswer: async ({ isFirstMessage }) => {
      firstMessageFlags.push(isFirstMessage);
      await new Promise((resolve) => setTimeout(resolve, 20));
      return { success: true, data: { answer: 'Stok tersedia.', llmUsed: false } };
    },
  },
});

mock.module(catalogUrl, {
  namedExports: {
    getAiCatalogProducts: async () => [
      { productId, variantId, productName: 'Kemeja Sailor', variantName: 'Kemeja Sailor M' },
      { productId, variantId: secondVariantId, productName: 'Kemeja Sailor', variantName: 'Kemeja Sailor L' },
    ],
  },
});

const { sendChatMessage } = await import(serviceUrl);

test('serializes concurrent sends per session so only the first sees isFirstMessage=true', async () => {
  userMessageCount = 0;
  firstMessageFlags.length = 0;
  responseTimes.length = 0;
  analysisResponse = {
    success: true,
    data: {
      intent: 'product_stock',
      answer: null,
      intentSource: 'model',
      entities: {
        status: 'exact',
        productId,
        variantId,
        productName: 'Kemeja Sailor',
        variantName: 'Kemeja Sailor M',
        groups: [],
        matchedVariantIds: [],
        colors: [],
        sizes: ['M'],
      },
    },
  };

  const [first, second] = await Promise.all([
    sendChatMessage({ sessionId, message: 'Stok Kemeja Sailor M?' }),
    sendChatMessage({ sessionId, message: 'Ada stok Kemeja Sailor M?' }),
  ]);

  assert.equal(first.reply, 'Stok tersedia.');
  assert.equal(second.reply, 'Stok tersedia.');
  assert.deepEqual(firstMessageFlags, [true, false]);
  assert.equal(userMessageCount, 2);
  assert.ok(responseTimes[1] > responseTimes[0], 'second request response time should include queue wait');
});

test('rejects exact names that do not match the catalog and uses the existing fallback', async () => {
  userMessageCount = 0;
  analysisResponse = {
    success: true,
    data: {
      intent: 'product_stock',
      answer: 'jawaban yang tidak valid',
      intentSource: 'model',
      entities: {
        status: 'exact',
        productId,
        variantId,
        productName: 'Nama produk lain',
        variantName: 'Kemeja Sailor M',
        groups: [],
        matchedVariantIds: [],
        colors: [],
        sizes: ['M'],
      },
    },
  };

  const result = await sendChatMessage({ sessionId, message: 'Stok Kemeja Sailor M?' });

  assert.equal(result.reply, 'Maaf kak, layanan sedang bermasalah. Coba lagi sebentar ya, atau tanya langsung ke admin.');
  assert.equal(result.intentSource, 'fallback');
});

test('does not treat multiple variants of one product as multiple product groups', async () => {
  userMessageCount = 0;
  analysisResponse = {
    success: true,
    data: {
      intent: 'product_comparison',
      answer: 'jawaban yang tidak valid',
      intentSource: 'model',
      entities: {
        status: 'multiple',
        productId: null,
        variantId: null,
        productName: null,
        variantName: null,
        groups: [[variantId], [secondVariantId]],
        matchedVariantIds: [],
        colors: [],
        sizes: [],
      },
    },
  };

  const result = await sendChatMessage({ sessionId, message: 'Bandingkan dua ukuran Kemeja Sailor' });

  assert.equal(result.reply, 'Maaf kak, layanan sedang bermasalah. Coba lagi sebentar ya, atau tanya langsung ke admin.');
  assert.equal(result.intentSource, 'fallback');
});
