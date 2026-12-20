import * as stockRepository from '../repositories/stock.repository.js';
import { mapAdminProduct } from '../utils/admin-product.mapper.js';
import { AppError } from '../utils/app-error.js';

export async function updateVariantStock({ productId, variantId, adminUserId, stock }) {
  const result = await stockRepository.updateVariantStock({
    productId,
    variantId,
    adminUserId,
    stock,
  });

  if (result.error === 'variant-not-found') {
    throw new AppError('Product variant not found.', 404);
  }

  return mapAdminProduct(result.product);
}
