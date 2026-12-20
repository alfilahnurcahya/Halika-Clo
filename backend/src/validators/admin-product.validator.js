import { AppError } from '../utils/app-error.js';

const MAX_LIMIT = 100;

export function validateAdminProductListQuery(req, res, next) {
  try {
    const rawLimit = req.query.limit;
    const rawSort = req.query.sort;

    if (rawSort !== undefined && rawSort !== 'name') {
      throw new AppError('Query parameter "sort" must be "name".', 400);
    }

    let limit = 50;
    if (rawLimit !== undefined) {
      if (typeof rawLimit !== 'string' || !/^\d+$/.test(rawLimit)) {
        throw new AppError('Query parameter "limit" must be a positive integer.', 400);
      }
      limit = Number(rawLimit);
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
        throw new AppError(`Query parameter "limit" must be between 1 and ${MAX_LIMIT}.`, 400);
      }
    }

    req.validatedAdminProductQuery = { limit, sort: 'name' };
    return next();
  } catch (error) {
    return next(error);
  }
}
