$ErrorActionPreference = 'Stop'
$repositoryPath = 'D:\ASAH DICODING\halika_clo-backend\backend\src\repositories\chat.repository.js'
$servicePath = 'D:\ASAH DICODING\halika_clo-backend\backend\src\services\chat.service.js'

$repository = @'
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
'@

$service = @'
import * as chatRepository from '../repositories/chat.repository.js';
import { AppError } from '../utils/app-error.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

function validateUuid(value, field) {
  if (typeof value !== 'string' || !UUID_PATTERN.test(value)) {
    throw new AppError(`${field} must be a valid UUID.`, 400);
  }
}

function validateMessageContent(content) {
  if (typeof content !== 'string' || content.trim().length === 0) {
    throw new AppError('Message content must not be empty.', 400);
  }
  return content.trim();
}

function normalizeIntent(intent) {
  if (intent === undefined || intent === null) return null;
  if (typeof intent !== 'string') throw new AppError('Intent must be a string.', 400);
  return intent.trim() || null;
}

function toExpiryDate(expiresAt) {
  if (expiresAt === undefined || expiresAt === null) return null;
  const date = expiresAt instanceof Date ? expiresAt : new Date(expiresAt);
  if (Number.isNaN(date.getTime()) || date.getTime() <= Date.now()) {
    throw new AppError('Session expiration must be a valid future date.', 400);
  }
  return date;
}

function throwForRepositoryError(error) {
  if (error === 'session-not-found') throw new AppError('Chat session not found.', 404);
  if (error === 'session-expired') throw new AppError('Chat session has expired.', 410);
  if (error === 'product-not-found') throw new AppError('Product not found.', 400);
  if (error === 'product-variant-not-found') {
    throw new AppError('Product variant does not belong to the specified product.', 400);
  }
}

async function getActiveSession(sessionId) {
  validateUuid(sessionId, 'sessionId');
  const session = await chatRepository.findChatSessionById(sessionId);
  if (!session) throw new AppError('Chat session not found.', 404);
  if (session.expiresAt && session.expiresAt <= new Date()) {
    throw new AppError('Chat session has expired.', 410);
  }
  return session;
}

export async function createChatSession({ expiresAt } = {}) {
  const session = await chatRepository.createChatSession({ expiresAt: toExpiryDate(expiresAt) });
  return {
    id: session.id,
    createdAt: session.createdAt,
    expiresAt: session.expiresAt,
  };
}

export async function saveUserMessage({
  sessionId,
  content,
  intent,
  productId,
  productSourceId,
} = {}) {
  validateUuid(sessionId, 'sessionId');
  const normalizedContent = validateMessageContent(content);
  const normalizedIntent = normalizeIntent(intent);

  if (productId !== undefined && productId !== null) validateUuid(productId, 'productId');
  if (productSourceId !== undefined && productSourceId !== null) {
    if (typeof productSourceId !== 'string' || productSourceId.trim().length === 0) {
      throw new AppError('productSourceId must be a non-empty string.', 400);
    }
    if (!productId) throw new AppError('productSourceId requires productId.', 400);
  }

  const result = await chatRepository.createChatMessage({
    sessionId,
    role: 'USER',
    content: normalizedContent,
    intent: normalizedIntent,
    productId: productId ?? null,
    productSourceId: productSourceId?.trim() ?? null,
  });
  if (result.error) throwForRepositoryError(result.error);
  return result.message;
}

export async function saveAssistantMessage({
  sessionId,
  content,
  intent,
  productId,
  productSourceId,
} = {}) {
  validateUuid(sessionId, 'sessionId');
  const normalizedContent = validateMessageContent(content);
  const normalizedIntent = normalizeIntent(intent);

  if ((productId !== undefined && productId !== null)
    || (productSourceId !== undefined && productSourceId !== null)) {
    throw new AppError('Assistant messages cannot reference products.', 400);
  }

  const result = await chatRepository.createChatMessage({
    sessionId,
    role: 'ASSISTANT',
    content: normalizedContent,
    intent: normalizedIntent,
  });
  if (result.error) throwForRepositoryError(result.error);
  return result.message;
}

export async function getChatHistory({ sessionId, page = DEFAULT_PAGE, limit = DEFAULT_LIMIT } = {}) {
  await getActiveSession(sessionId);

  if (!Number.isSafeInteger(page) || page < 1) {
    throw new AppError('page must be a positive integer.', 400);
  }
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
    throw new AppError(`limit must be an integer between 1 and ${MAX_LIMIT}.`, 400);
  }

  const { items, total } = await chatRepository.findChatMessages({ sessionId, page, limit });
  const totalPages = Math.ceil(total / limit);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
    },
  };
}
'@

[System.IO.File]::WriteAllText($repositoryPath, $repository, [System.Text.UTF8Encoding]::new($false))
[System.IO.File]::WriteAllText($servicePath, $service, [System.Text.UTF8Encoding]::new($false))
