import { AppError } from '../utils/app-error.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_LIMIT = 100;

function parsePositiveInteger(value, field, fallback, maximum = Number.MAX_SAFE_INTEGER) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    throw new AppError(`${field} must be a positive integer.`, 400);
  }

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed > maximum) {
    throw new AppError(`${field} is outside the supported range.`, 400);
  }
  return parsed;
}

export function validateChatHistoryRequest(req, res, next) {
  try {
    if (typeof req.params.sessionId !== 'string' || !UUID_PATTERN.test(req.params.sessionId)) {
      throw new AppError('sessionId must be a valid UUID.', 400);
    }

    req.validatedChatHistoryQuery = {
      sessionId: req.params.sessionId,
      page: parsePositiveInteger(req.query.page, 'page', 1),
      limit: parsePositiveInteger(req.query.limit, 'limit', 20, MAX_LIMIT),
    };
    return next();
  } catch (error) {
    return next(error);
  }
}

const MAX_MESSAGE_LENGTH = 500;

export function validateSendChatMessageRequest(req, res, next) {
  try {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      throw new AppError('Request body must be a JSON object.', 400);
    }

    const { sessionId, message } = req.body;

    if (typeof sessionId !== 'string' || !UUID_PATTERN.test(sessionId)) {
      throw new AppError('sessionId must be a valid UUID.', 400);
    }

    if (typeof message !== 'string') {
      throw new AppError('Message must be a string.', 400);
    }

    const normalizedMessage = message.trim();

    if (!normalizedMessage) {
      throw new AppError('Message must not be empty.', 400);
    }

    if ([...normalizedMessage].length > MAX_MESSAGE_LENGTH) {
      throw new AppError(`Message must not exceed ${MAX_MESSAGE_LENGTH} characters.`, 400);
    }

    req.validatedChatMessage = {
      sessionId,
      message: normalizedMessage,
    };

    return next();
  } catch (error) {
    return next(error);
  }
}

export function validateAdminChatLogsRequest(req, res, next) {
  try {
    const intentParam = req.query.intent;
    let intent;

    if (intentParam !== undefined) {
      if (typeof intentParam !== 'string') {
        throw new AppError('intent must be a string.', 400);
      }

      intent = intentParam.trim();

      if (!intent || intent.length > 100) {
        throw new AppError('intent must contain 1 to 100 characters.', 400);
      }
    }

    req.validatedAdminChatLogsQuery = {
      page: parsePositiveInteger(req.query.page, 'page', 1),
      limit: parsePositiveInteger(req.query.limit, 'limit', 20, MAX_LIMIT),
      ...(intent ? { intent } : {}),
    };

    return next();
  } catch (error) {
    return next(error);
  }
}
