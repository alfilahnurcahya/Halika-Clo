import * as chatRepository from '../repositories/chat.repository.js';
import { analyzeMessage, generateAnswer } from './ai-service.client.js';
import { getAiCatalogProducts } from './ai-catalog.service.js';
import { AppError } from '../utils/app-error.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;
const CHAT_FALLBACK_REPLY = 'Maaf kak, layanan sedang bermasalah. Coba lagi sebentar ya, atau tanya langsung ke admin.';
const chatSendQueues = new Map();

async function withSessionSendLock(sessionId, operation) {
  const key = sessionId.toLowerCase();
  const previous = chatSendQueues.get(key) ?? Promise.resolve();
  let release;
  const current = new Promise((resolve) => {
    release = resolve;
  });
  const tail = previous.then(() => current);
  chatSendQueues.set(key, tail);

  await previous;
  try {
    return await operation();
  } finally {
    release();
    if (chatSendQueues.get(key) === tail) chatSendQueues.delete(key);
  }
}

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

function normalizeNullableString(value, field) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw new AppError(`${field} must be a string or null.`, 400);
  return value.trim() || null;
}

function normalizeNullableBoolean(value, field) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'boolean') throw new AppError(`${field} must be a boolean or null.`, 400);
  return value;
}

function normalizeConfidence(value) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new AppError('confidence must be a number between 0 and 1, or null.', 400);
  }
  return value;
}

function normalizeResponseTime(value) {
  if (value === undefined || value === null) return null;
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new AppError('responseTimeMs must be a non-negative integer, or null.', 400);
  }
  return value;
}

function normalizeStringArray(value, field) {
  if (value === undefined || value === null) return null;
  if (!Array.isArray(value)) throw new AppError(`${field} must be an array of strings or null.`, 400);
  return value.map((item) => {
    if (typeof item !== 'string' || item.trim().length === 0) {
      throw new AppError(`${field} must contain non-empty strings.`, 400);
    }
    return item.trim();
  });
}

function normalizeGroups(value) {
  if (value === undefined || value === null) return null;
  if (!Array.isArray(value) || value.some((group) => !Array.isArray(group))) {
    throw new AppError('groups must be a nested array or null.', 400);
  }
  return value.map((group, index) => normalizeUuidArray(group, `groups[${index}]`));
}

function normalizeUuidArray(value, field) {
  const values = normalizeStringArray(value, field);
  if (values === null) return null;
  values.forEach((id) => validateUuid(id, field));
  return values;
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
  if (error === 'variant-requires-product') {
    throw new AppError('variantId requires productId.', 400);
  }
  if (error === 'assistant-product-reference') {
    throw new AppError('Assistant messages cannot reference products.', 400);
  }
  if (error === 'invalid-message-pair') {
    throw new AppError('User and assistant messages must belong to the same session and use valid roles.', 400);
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

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function aiContractError(stage) {
  const error = new Error(`AI ${stage} response does not match the contract.`);
  error.code = `AI_${stage.toUpperCase()}_INVALID_RESPONSE`;
  return error;
}

function responseNullableString(value, stage, field) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw aiContractError(stage);
  return value.trim() || null;
}

function responseNullableBoolean(value, stage) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'boolean') throw aiContractError(stage);
  return value;
}

function responseNullableConfidence(value, stage) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
    throw aiContractError(stage);
  }
  return value;
}

function responseUuid(value, stage) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || !UUID_PATTERN.test(value)) throw aiContractError(stage);
  return value;
}

function responseUuidArray(value, stage, nested = false) {
  if (value === undefined || value === null) return null;
  if (!Array.isArray(value)) throw aiContractError(stage);
  const groups = nested ? value : [value];
  if (groups.some((group) => !Array.isArray(group))) throw aiContractError(stage);
  for (const group of groups) {
    for (const item of group) {
      if (typeof item !== 'string' || !UUID_PATTERN.test(item)) throw aiContractError(stage);
    }
  }
  return nested ? groups : value;
}

function responseStringArray(value, stage) {
  if (value === undefined || value === null) return null;
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string' || !item.trim())) {
    throw aiContractError(stage);
  }
  return value.map((item) => item.trim());
}

function parseAnalyzeResponse(response, products) {
  const stage = 'analyze';
  if (!isObject(response) || response.success !== true || !isObject(response.data)) {
    throw aiContractError(stage);
  }

  const data = response.data;
  if (typeof data.intent !== 'string' || !data.intent.trim() || !Object.hasOwn(data, 'answer')) {
    throw aiContractError(stage);
  }
  let answer = null;
  if (data.answer !== null) {
    if (typeof data.answer !== 'string' || !data.answer.trim()) throw aiContractError(stage);
    answer = data.answer.trim();
  }
  if (!isObject(data.entities)) throw aiContractError(stage);

  const entities = data.entities;
  const status = responseNullableString(entities.status, stage, 'entities.status');
  const validStatuses = new Set(['exact', 'ambiguous', 'multiple', 'not_found']);
  if (!validStatuses.has(status)) throw aiContractError(stage);
  for (const field of ['productId', 'variantId', 'productName', 'variantName']) {
    if (!Object.hasOwn(entities, field)) throw aiContractError(stage);
  }

  const productId = responseUuid(entities.productId, stage);
  const variantId = responseUuid(entities.variantId, stage);
  const productName = responseNullableString(entities.productName, stage, 'entities.productName');
  const variantName = responseNullableString(entities.variantName, stage, 'entities.variantName');
  const matchedVariantIds = responseUuidArray(entities.matchedVariantIds, stage);
  const groups = responseUuidArray(entities.groups, stage, true);

  const variantProductById = new Map(products.map((product) => [product.variantId, product.productId]));
  const catalogProductIds = new Set(products.map((product) => product.productId));
  const candidateVariantIds = new Set([...(matchedVariantIds ?? []), ...(groups ?? []).flat()]);
  if ([...candidateVariantIds].some((id) => !variantProductById.has(id))) {
    throw aiContractError(stage);
  }

  if (status === 'exact') {
    const exactItem = products.find((product) => product.productId === productId && product.variantId === variantId);
    if (!productId || !variantId || !productName || !variantName || !exactItem || variantProductById.get(variantId) !== productId || productName !== exactItem.productName || variantName !== exactItem.variantName) {
      throw aiContractError(stage);
    }
  } else if (status === 'ambiguous') {
    if (entities.variantId !== null || entities.variantName !== null) throw aiContractError(stage);
    if (entities.productName !== null && (typeof entities.productName !== 'string' || !entities.productName.trim())) {
      throw aiContractError(stage);
    }
    if (productId && !catalogProductIds.has(productId)) throw aiContractError(stage);

    const candidateProductIds = new Set([...candidateVariantIds].map((id) => variantProductById.get(id)));
    if (productId && [...candidateProductIds].some((id) => id !== productId)) {
      throw aiContractError(stage);
    }
    if (productName) {
      if (candidateProductIds.size !== 1) throw aiContractError(stage);
      const candidateProductId = productId ?? [...candidateProductIds][0];
      const candidateProduct = products.find((product) => product.productId === candidateProductId);
      if (!candidateProduct || productName !== candidateProduct.productName) throw aiContractError(stage);
    }
  } else if (status === 'multiple') {
    if (entities.productId !== null || entities.variantId !== null || entities.productName !== null || entities.variantName !== null) {
      throw aiContractError(stage);
    }
    // Only reject a contradiction when the supplied groups identify products.
    // Multiple variants of one parent product still represent one product group.
    const groupedProductIds = new Set((groups ?? []).flat().map((id) => variantProductById.get(id)));
    if (groupedProductIds.size === 1) throw aiContractError(stage);
  } else if (status === 'not_found') {
    if (
      entities.productId !== null ||
      entities.variantId !== null ||
      entities.productName !== null ||
      entities.variantName !== null ||
      !Array.isArray(groups) ||
      groups.length !== 0 ||
      !Array.isArray(matchedVariantIds) ||
      matchedVariantIds.length !== 0
    ) {
      throw aiContractError(stage);
    }
  }

  if (status !== 'exact' && variantId !== null) {
    throw aiContractError(stage);
  }

  const intentSource = responseNullableString(data.intentSource, stage, 'intentSource') || 'model';
  return {
    intent: data.intent.trim(),
    intentModel: responseNullableString(data.intentModel, stage, 'intentModel'),
    intentSource,
    confidence: responseNullableConfidence(data.confidence, stage),
    needsClarification: responseNullableBoolean(data.needsClarification, stage),
    correction: responseNullableString(data.correction, stage, 'correction'),
    subtype: responseNullableString(data.subtype, stage, 'subtype'),
    entities: {
      status,
      productId,
      variantId,
      productName,
      variantName,
      groups,
      matchedVariantIds,
      colors: responseStringArray(entities.colors, stage),
      sizes: responseStringArray(entities.sizes, stage),
    },
    answer,
  };
}

function parseAnswerResponse(response) {
  const stage = 'answer';
  if (!isObject(response) || response.success !== true || !isObject(response.data)) {
    throw aiContractError(stage);
  }

  const { answer, llmUsed, llmFallbackReason } = response.data;
  if (typeof answer !== 'string' || !answer.trim()) throw aiContractError(stage);
  if (llmUsed !== undefined && llmUsed !== null && typeof llmUsed !== 'boolean') {
    throw aiContractError(stage);
  }
  if (llmFallbackReason !== undefined && llmFallbackReason !== null && typeof llmFallbackReason !== 'string') {
    throw aiContractError(stage);
  }

  return {
    answer: answer.trim(),
    llmUsed: llmUsed ?? false,
    llmFallbackReason: llmFallbackReason?.trim() || null,
  };
}

function getAiFallbackReason(error, stage) {
  if (error?.code === `AI_${stage.toUpperCase()}_INVALID_RESPONSE`) return error.code;
  if (error?.statusCode === 504) return `AI_${stage.toUpperCase()}_TIMEOUT`;
  if (error?.statusCode === 503) return `AI_${stage.toUpperCase()}_UNAVAILABLE`;
  if (error?.statusCode === 502) return `AI_${stage.toUpperCase()}_UPSTREAM_ERROR`;
  return `AI_${stage.toUpperCase()}_FAILED`;
}

export async function createChatSession({ expiresAt } = {}) {
  const session = await chatRepository.createChatSession({ expiresAt: toExpiryDate(expiresAt) });
  return {
    id: session.id,
    createdAt: session.createdAt,
    expiresAt: session.expiresAt,
  };
}

function prepareUserMessage({ sessionId, content, intent, productId, variantId, intentModel, intentSource, confidence, needsClarification, correction, subtype, entityStatus, groups, matchedVariantIds, colors, sizes, responseTimeMs } = {}) {
  validateUuid(sessionId, 'sessionId');
  const normalizedContent = validateMessageContent(content);
  const normalizedIntent = normalizeIntent(intent);

  if (productId !== undefined && productId !== null) validateUuid(productId, 'productId');
  if (variantId !== undefined && variantId !== null) {
    validateUuid(variantId, 'variantId');
    if (!productId) throw new AppError('variantId requires productId.', 400);
  }

  return {
    sessionId,
    role: 'USER',
    content: normalizedContent,
    intent: normalizedIntent,
    productId: productId ?? null,
    variantId: variantId ?? null,
    intentModel: normalizeNullableString(intentModel, 'intentModel'),
    intentSource: normalizeNullableString(intentSource, 'intentSource'),
    confidence: normalizeConfidence(confidence),
    needsClarification: normalizeNullableBoolean(needsClarification, 'needsClarification'),
    correction: normalizeNullableString(correction, 'correction'),
    subtype: normalizeNullableString(subtype, 'subtype'),
    entityStatus: normalizeNullableString(entityStatus, 'entityStatus'),
    groups: normalizeGroups(groups),
    matchedVariantIds: normalizeUuidArray(matchedVariantIds, 'matchedVariantIds'),
    colors: normalizeStringArray(colors, 'colors'),
    sizes: normalizeStringArray(sizes, 'sizes'),
    responseTimeMs: normalizeResponseTime(responseTimeMs),
  };
}

export async function saveUserMessage(input = {}) {
  const message = prepareUserMessage(input);
  const result = await chatRepository.createChatMessage(message);
  if (result.error) throwForRepositoryError(result.error);
  return result.message;
}

function prepareAssistantMessage({ sessionId, content, intent, productId, variantId, llmUsed, llmFallbackReason } = {}) {
  validateUuid(sessionId, 'sessionId');
  const normalizedContent = validateMessageContent(content);
  const normalizedIntent = normalizeIntent(intent);

  if ((productId !== undefined && productId !== null) || (variantId !== undefined && variantId !== null)) {
    throw new AppError('Assistant messages cannot reference products.', 400);
  }

  return {
    sessionId,
    role: 'ASSISTANT',
    content: normalizedContent,
    intent: normalizedIntent,
    llmUsed: normalizeNullableBoolean(llmUsed, 'llmUsed'),
    llmFallbackReason: normalizeNullableString(llmFallbackReason, 'llmFallbackReason'),
  };
}

export async function saveAssistantMessage(input = {}) {
  const message = prepareAssistantMessage(input);
  const result = await chatRepository.createChatMessage(message);
  if (result.error) throwForRepositoryError(result.error);
  return result.message;
}

export async function sendChatMessage(input = {}) {
  const startedAt = Date.now();
  validateUuid(input.sessionId, 'sessionId');
  return withSessionSendLock(input.sessionId, () => sendChatMessageLocked(input, startedAt));
}

async function sendChatMessageLocked({ sessionId, message } = {}, startedAt) {
  validateUuid(sessionId, 'sessionId');
  const normalizedMessage = validateMessageContent(message);
  await getActiveSession(sessionId);

  const previousUserMessages = await chatRepository.countUserMessages(sessionId);
  const isFirstMessage = previousUserMessages === 0;
  const products = await getAiCatalogProducts();

  let analysis = null;
  let reply = CHAT_FALLBACK_REPLY;
  let intentSource = 'fallback';
  let llmUsed = false;
  let llmFallbackReason = null;
  let failedStage = 'analyze';

  try {
    const response = await analyzeMessage({ message: normalizedMessage, products });
    analysis = parseAnalyzeResponse(response, products);
    intentSource = analysis.intentSource;

    if (analysis.answer !== null) {
      reply = analysis.answer;
      llmUsed = false;
    } else {
      failedStage = 'answer';
      const answerResponse = await generateAnswer({
        intent: analysis.intent,
        message: normalizedMessage,
        isFirstMessage,
        products,
      });
      const parsedAnswer = parseAnswerResponse(answerResponse);
      reply = parsedAnswer.answer;
      llmUsed = parsedAnswer.llmUsed;
      llmFallbackReason = parsedAnswer.llmFallbackReason;
    }
  } catch (error) {
    llmUsed = false;
    llmFallbackReason = getAiFallbackReason(error, failedStage);
    // Preserve successful analysis metadata when only answer generation fails.
    if (!analysis) intentSource = 'fallback';
  }

  const responseTimeMs = normalizeResponseTime(Date.now() - startedAt);
  const userMessage = prepareUserMessage({
    sessionId,
    content: normalizedMessage,
    intent: analysis?.intent ?? null,
    intentModel: analysis?.intentModel ?? null,
    intentSource,
    confidence: analysis?.confidence ?? null,
    needsClarification: analysis?.needsClarification ?? null,
    correction: analysis?.correction ?? null,
    subtype: analysis?.subtype ?? null,
    entityStatus: analysis?.entities.status ?? null,
    productId: analysis?.entities.productId ?? null,
    variantId: analysis?.entities.variantId ?? null,
    groups: analysis?.entities.groups ?? null,
    matchedVariantIds: analysis?.entities.matchedVariantIds ?? null,
    colors: analysis?.entities.colors ?? null,
    sizes: analysis?.entities.sizes ?? null,
    responseTimeMs,
  });

  const assistantMessage = prepareAssistantMessage({
    sessionId,
    content: reply,
    intent: analysis?.intent ?? null,
    llmUsed,
    llmFallbackReason,
  });

  const result = await chatRepository.createChatMessagePair({ userMessage, assistantMessage });
  if (result.error) throwForRepositoryError(result.error);

  return {
    reply,
    products: [],
    intentSource,
  };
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

export async function getAdminChatLogs({ page = DEFAULT_PAGE, limit = DEFAULT_LIMIT, intent } = {}) {
  if (!Number.isSafeInteger(page) || page < 1) {
    throw new AppError('page must be a positive integer.', 400);
  }

  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
    throw new AppError(`limit must be an integer between 1 and ${MAX_LIMIT}.`, 400);
  }

  const normalizedIntent = normalizeNullableString(intent, 'intent');

  const { items, total } = await chatRepository.findAdminChatLogs({
    page,
    limit,
    intent: normalizedIntent,
  });

  const totalPages = Math.ceil(total / limit);

  return {
    items: items.map((item) => ({
      id: item.id,
      createdAt: item.createdAt,
      message: item.content,
      answer: item.assistantReply?.content ?? null,
      intent: item.intent,
      confidence: item.confidence,
      intentSource: item.intentSource,
      responseMs: item.responseTimeMs,
      llmUsed: item.assistantReply?.llmUsed ?? false,
      productName: item.product?.name ?? null,
      size: item.variant?.size ?? null,
      color: item.variant?.color ?? null,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
    },
  };
}
