import { getPrismaClient } from '../config/database.js';

const chatMessageSelect = {
  id: true,
  sessionId: true,
  role: true,
  content: true,
  intent: true,
  productId: true,
  productSourceId: true,
  createdAt: true,
};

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

export async function createChatMessage(input) {
  const prisma = getPrismaClient();

  return prisma.$transaction(async (tx) => {
    // Lock the session and check expiry in the same transaction as the write.
    const sessions = await tx.$queryRaw`
      SELECT "id", "expiresAt"
      FROM "ChatSession"
      WHERE "id" = ${input.sessionId}::uuid
      FOR UPDATE
    `;

    if (sessions.length === 0) return { error: 'session-not-found' };
    if (sessions[0].expiresAt && sessions[0].expiresAt <= new Date()) {
      return { error: 'session-expired' };
    }

    if (input.productId) {
      if (input.productSourceId) {
        const variant = await tx.productVariant.findFirst({
          where: { productId: input.productId, sourceId: input.productSourceId },
          select: { id: true },
        });
        if (!variant) return { error: 'product-variant-not-found' };
      } else {
        const product = await tx.product.findUnique({
          where: { id: input.productId },
          select: { id: true },
        });
        if (!product) return { error: 'product-not-found' };
      }
    }

    const now = new Date();
    await tx.chatSession.update({
      where: { id: input.sessionId },
      data: { updatedAt: now },
    });

    const message = await tx.chatMessage.create({
      data: {
        sessionId: input.sessionId,
        role: input.role,
        content: input.content,
        intent: input.intent ?? null,
        productId: input.productId ?? null,
        productSourceId: input.productSourceId ?? null,
      },
      select: chatMessageSelect,
    });

    return { message };
  });
}

export async function findChatMessages({ sessionId, page, limit }) {
  const prisma = getPrismaClient();
  const where = { sessionId };
  const skip = (page - 1) * limit;

  return prisma.$transaction(async (tx) => {
    const total = await tx.chatMessage.count({ where });
    const items = await tx.chatMessage.findMany({
      where,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      skip,
      take: limit,
      select: chatMessageSelect,
    });

    return { items, total };
  }, { isolationLevel: 'RepeatableRead' });
}