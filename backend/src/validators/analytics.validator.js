import { AppError } from '../utils/app-error.js';

const ALLOWED_PERIODS = [7, 30, 90];
const DEFAULT_PERIOD = 30;

export function validateAnalyticsQuery(req, res, next) {
  try {
    const rawDays = req.query.days;

    let days = DEFAULT_PERIOD;

    if (rawDays !== undefined) {
      if (typeof rawDays !== 'string' || rawDays.trim() === '') {
        throw new AppError('Query parameter days must be 7, 30, or 90.', 400);
      }

      days = Number(rawDays);

      if (!Number.isInteger(days) || !ALLOWED_PERIODS.includes(days)) {
        throw new AppError('Query parameter days must be 7, 30, or 90.', 400);
      }
    }

    req.validatedAnalyticsQuery = { days };

    next();
  } catch (error) {
    next(error);
  }
}
