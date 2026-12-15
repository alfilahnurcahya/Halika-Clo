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