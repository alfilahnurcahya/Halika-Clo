import { AppError } from '../utils/app-error.js';

const SORT_OPTIONS = new Set(['name_asc', 'name_desc', 'price_asc', 'price_desc']);
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function readOptionalString(query, key, maxLength) {
  const value = query[key];
  if (value === undefined) return undefined;
  if (typeof value !== 'string') throw new AppError(`Query parameter "${key}" must be a single string.`, 400);

  const normalized = value.trim();
  if (!normalized) throw new AppError(`Query parameter "${key}" cannot be empty.`, 400);
  if (normalized.length > maxLength) throw new AppError(`Query parameter "${key}" is too long.`, 400);
  return normalized;
}

function parsePositiveInteger(query, key, fallback, maxValue = Number.MAX_SAFE_INTEGER) {
  const value = query[key];
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    throw new AppError(`Query parameter "${key}" must be a positive integer.`, 400);
  }

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maxValue) {
    throw new AppError(`Query parameter "${key}" must be between 1 and ${maxValue}.`, 400);
  }
  return parsed;
}

export function validateProductListQuery(req, res, next) {
  try {
    const search = readOptionalString(req.query, 'search', 100);
    const category = readOptionalString(req.query, 'category', 100);
    const size = readOptionalString(req.query, 'size', 50);
    const color = readOptionalString(req.query, 'color', 50);
    const rawInStock = readOptionalString(req.query, 'inStock', 5);
    const rawSort = readOptionalString(req.query, 'sort', 20);

    if (category && !SLUG_PATTERN.test(category)) {
      throw new AppError('Query parameter "category" must be a category slug.', 400);
    }
    if (rawInStock !== undefined && !['true', 'false'].includes(rawInStock.toLowerCase())) {
      throw new AppError('Query parameter "inStock" must be true or false.', 400);
    }
    if (rawSort !== undefined && !SORT_OPTIONS.has(rawSort)) {
      throw new AppError(`Query parameter "sort" must be one of: ${[...SORT_OPTIONS].join(', ')}.`, 400);
    }

    req.validatedProductQuery = {
      search,
      category,
      size,
      color,
      inStock: rawInStock === undefined ? undefined : rawInStock.toLowerCase() === 'true',
      sort: rawSort ?? 'name_asc',
      page: parsePositiveInteger(req.query, 'page', 1),
      limit: parsePositiveInteger(req.query, 'limit', 12, 50),
    };
    next();
  } catch (error) {
    next(error);
  }
}

export function validateProductSlug(req, res, next) {
  if (typeof req.params.slug !== 'string' || !SLUG_PATTERN.test(req.params.slug)) {
    return next(new AppError('Product slug is invalid.', 400));
  }
  return next();
}
