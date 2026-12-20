import { getPrismaClient } from '../config/database.js';

const chatMessageSelect = {
  id: true,
  sessionId: true,
  role: true,
  content: true,
  intent: true,
  productId: true,
  variantId: true,
  intentModel: true,
  intentSource: true,
  confidence: true,
  needsClarification: true,
  correction: true,
  subtype: true,
  entityStatus: true,
  groups: true,
  matchedVariantIds: true,
  colors: true,
  sizes: true,
  responseTimeMs: true,
  llmUsed: true,
  llmFallbackReason: true,
  createdAt: true,
};

const nullableJsonFields = ['groups', 'matchedVariantIds', 'colors', 'sizes'];

export function createChatSession({ expiresAt = null } = {}) {
  return getPrismaClient().chatSession.create({
    data: { expiresAt },
    select: {
      id: true,
      createdAt: true,
      updatedAt: true,
      expiresAt: true,
    },
  });
}

export function findChatSessionById(id) {
  return getPrismaClient().chatSession.findUnique({
    where: { id },
    select: {
      id: true,
      createdAt: true,
      updatedAt: true,
      expiresAt: true,
    },
  });
}

async function lockActiveChatSession(tx, sessionId) {
  const sessions = await tx.$queryRaw`
    SELECT "id", "expiresAt"
    FROM "ChatSession"
    WHERE "id" = ${sessionId}::uuid
    FOR UPDATE
  `;
  if (sessions.length === 0) return 'session-not-found';
  if (sessions[0].expiresAt && sessions[0].expiresAt <= new Date()) return 'session-expired';
  return null;
}

async function validateMessageReferences(tx, input) {
  const hasProductId = input.productId !== undefined && input.productId !== null;
  const hasVariantId = input.variantId !== undefined && input.variantId !== null;
  if (input.role === 'ASSISTANT' && (hasProductId || hasVariantId)) return 'assistant-product-reference';
  if (hasVariantId && !hasProductId) return 'variant-requires-product';
  if (hasProductId) {
    const product = await tx.product.findUnique({ where: { id: input.productId }, select: { id: true } });
    if (!product) return 'product-not-found';
    if (hasVariantId) {
      const variant = await tx.productVariant.findFirst({
        where: { id: input.variantId, productId: input.productId },
        select: { id: true },
      });
      if (!variant) return 'product-variant-not-found';
    }
  }
  return null;
}

function buildChatMessageData(input) {
  const data = {
    sessionId: input.sessionId,
    replyToMessageId: input.replyToMessageId ?? null,
    role: input.role,
    content: input.content,
    intent: input.intent ?? null,
    productId: input.productId ?? null,
    variantId: input.variantId ?? null,
    intentModel: input.intentModel ?? null,
    intentSource: input.intentSource ?? null,
    confidence: input.confidence ?? null,
    needsClarification: input.needsClarification ?? null,
    correction: input.correction ?? null,
    subtype: input.subtype ?? null,
    entityStatus: input.entityStatus ?? null,
    responseTimeMs: input.responseTimeMs ?? null,
    llmUsed: input.llmUsed ?? null,
    llmFallbackReason: input.llmFallbackReason ?? null,
  };
  // Omit null/undefined JSON values so Prisma writes SQL NULL rather than a JSON null.
  for (const field of nullableJsonFields) {
    if (input[field] !== null && input[field] !== undefined) data[field] = input[field];
  }
  return data;
}

function createChatMessageRecord(tx, input) {
  return tx.chatMessage.create({ data: buildChatMessageData(input), select: chatMessageSelect });
}

async function touchChatSession(tx, sessionId) {
  await tx.chatSession.update({ where: { id: sessionId }, data: { updatedAt: new Date() } });
}

export async function createChatMessage(input) {
  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const sessionError = await lockActiveChatSession(tx, input.sessionId);
    if (sessionError) return { error: sessionError };
    const referenceError = await validateMessageReferences(tx, input);
    if (referenceError) return { error: referenceError };
    await touchChatSession(tx, input.sessionId);
    return { message: await createChatMessageRecord(tx, input) };
  });
}

export async function createChatMessagePair({ userMessage, assistantMessage }) {
  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    if (userMessage?.role !== 'USER' || assistantMessage?.role !== 'ASSISTANT' || !userMessage.sessionId || userMessage.sessionId !== assistantMessage.sessionId) {
      return { error: 'invalid-message-pair' };
    }
    const sessionError = await lockActiveChatSession(tx, userMessage.sessionId);
    if (sessionError) return { error: sessionError };
    const userReferenceError = await validateMessageReferences(tx, userMessage);
    if (userReferenceError) return { error: userReferenceError };
    const assistantReferenceError = await validateMessageReferences(tx, assistantMessage);
    if (assistantReferenceError) return { error: assistantReferenceError };
    await touchChatSession(tx, userMessage.sessionId);
    const user = await createChatMessageRecord(tx, userMessage);

    const assistant = await createChatMessageRecord(tx, {
      ...assistantMessage,
      replyToMessageId: user.id,
    });
    return { userMessage: user, assistantMessage: assistant };
  });
}

export function countUserMessages(sessionId) {
  return getPrismaClient().chatMessage.count({
    where: { sessionId, role: 'USER' },
  });
}
export async function findChatMessages({ sessionId, page, limit }) {
  const prisma = getPrismaClient();
  const where = { sessionId };
  const skip = (page - 1) * limit;

  return prisma.$transaction(
    async (tx) => {
      const total = await tx.chatMessage.count({ where });
      const items = await tx.chatMessage.findMany({
        where,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        skip,
        take: limit,
        select: chatMessageSelect,
      });

      return { items, total };
    },
    { isolationLevel: 'RepeatableRead' },
  );
}

export async function findAdminChatLogs({ page, limit, intent } = {}) {
  const prisma = getPrismaClient();

  const where = {
    role: 'USER',
    ...(intent ? { intent } : {}),
  };

  const skip = (page - 1) * limit;

  return prisma.$transaction(
    async (tx) => {
      const total = await tx.chatMessage.count({ where });

      const items = await tx.chatMessage.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take: limit,
        select: {
          id: true,
          createdAt: true,
          content: true,
          intent: true,
          confidence: true,
          intentSource: true,
          responseTimeMs: true,

          product: {
            select: {
              name: true,
            },
          },

          variant: {
            select: {
              size: true,
              color: true,
            },
          },

          assistantReply: {
            select: {
              content: true,
              llmUsed: true,
            },
          },
        },
      });

      return { items, total };
    },
    {
      isolationLevel: 'RepeatableRead',
    },
  );
}