import { AppError } from '../utils/app-error.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function validateStockUpdate(req, res, next) {
  try {
    const { id, variantId } = req.params;
    const { stock } = req.body;

    if (!UUID_PATTERN.test(id)) {
      throw new AppError('Invalid product ID.', 400);
    }

    if (!UUID_PATTERN.test(variantId)) {
      throw new AppError('Invalid variant ID.', 400);
    }

    if (!Number.isSafeInteger(stock) || stock < 0 || stock > 9999) {
      throw new AppError('Stock must be an integer between 0 and 9999.', 400);
    }

    req.validatedStockUpdate = {
      productId: id,
      variantId,
      stock,
    };

    return next();
  } catch (error) {
    return next(error);
  }
}
