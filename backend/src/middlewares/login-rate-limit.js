import { AppError } from '../utils/app-error.js';

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const MAX_TRACKED_CLIENTS = 50_000;
const attemptsByClient = new Map();

function pruneExpiredAttempts(now) {
  for (const [clientKey, attempt] of attemptsByClient) {
    if (attempt.resetAt <= now) attemptsByClient.delete(clientKey);
  }
}

export function limitLoginAttempts(req, res, next) {
  const now = Date.now();
  const clientKey = req.ip || req.socket?.remoteAddress || 'unknown';
  let attempt = attemptsByClient.get(clientKey);

  if (!attempt || attempt.resetAt <= now) {
    if (attemptsByClient.size >= MAX_TRACKED_CLIENTS) pruneExpiredAttempts(now);
    if (attemptsByClient.size >= MAX_TRACKED_CLIENTS) {
      res.set('Retry-After', String(Math.ceil(WINDOW_MS / 1000)));
      return next(new AppError('Too many login attempts. Try again later.', 429));
    }

    attempt = { count: 0, resetAt: now + WINDOW_MS };
    attemptsByClient.set(clientKey, attempt);
  }

  if (attempt.count >= MAX_ATTEMPTS) {
    res.set('Retry-After', String(Math.max(1, Math.ceil((attempt.resetAt - now) / 1000))));
    return next(new AppError('Too many login attempts. Try again later.', 429));
  }

  attempt.count += 1;
  // Successful login clears the bucket; failed and malformed attempts remain counted.
  res.once('finish', () => {
    if (res.statusCode === 200) attemptsByClient.delete(clientKey);
  });

  return next();
}
