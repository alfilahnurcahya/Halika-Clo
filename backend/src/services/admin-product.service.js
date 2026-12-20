import * as adminProductRepository from '../repositories/admin-product.repository.js';
import { mapAdminProduct } from '../utils/admin-product.mapper.js';
import { AppError } from '../utils/app-error.js';

export async function listAdminProducts(query) {
  const products = await adminProductRepository.findAdminProducts(query);
  return products.map(mapAdminProduct);
}

export async function archiveAdminProduct(productId) {
  const result = await adminProductRepository.archiveAdminProduct(productId);

  if (result.error === 'product-not-found') {
    throw new AppError('Product not found.', 404);
  }

  if (result.error === 'already-archived') {
    throw new AppError('Product is already archived.', 409);
  }

  return mapAdminProduct(result.product);
}

export async function deleteAdminProduct(productId) {
  try {
    const result = await adminProductRepository.deleteAdminProduct(productId);

    if (result.error === 'product-not-found') {
      throw new AppError('Product not found.', 404);
    }

    if (result.error === 'related-history') {
      throw new AppError('Product cannot be permanently deleted because it has stock or sales history, chat references, or imported source data.', 409);
    }

    return { id: result.id };
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error?.code === 'P2003') {
      throw new AppError('Product has historical records and cannot be permanently deleted.', 409);
    }
    throw error;
  }
}

function slugify(value) {
  const slug = value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  return slug || 'product';
}

export async function createAdminProduct(input) {
  const slugBase = slugify(input.name);

  // Retry unique conflicts so a simultaneous create with the same name can use a suffix.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const result = await adminProductRepository.createAdminProduct({ input, slugBase });
      if (result.error === 'category-not-found') throw new AppError('Category not found.', 404);
      if (result.error === 'category-ambiguous') {
        throw new AppError('Category name matches more than one active category.', 409);
      }
      if (result.error === 'slug-conflict') {
        throw new AppError('A unique product slug could not be generated.', 409);
      }
      return mapAdminProduct(result.product);
    } catch (error) {
      if (error instanceof AppError) throw error;
      if (error?.code === 'P2002') {
        if (attempt < 2) continue;
        throw new AppError('A product or variant identifier already exists. Please retry.', 409);
      }
      throw error;
    }
  }

  throw new AppError('A product identifier conflict occurred. Please retry.', 409);
}

export async function updateAdminProduct({ productId, input, adminUserId }) {
  try {
    const result = await adminProductRepository.updateAdminProduct({
      productId,
      input,
      adminUserId,
    });

    if (result.error === 'product-not-found') {
      throw new AppError('Product not found.', 404);
    }

    if (result.error === 'category-not-found') {
      throw new AppError('Category not found.', 404);
    }

    if (result.error === 'category-ambiguous') {
      throw new AppError('Category name matches more than one active category.', 409);
    }

    if (result.error === 'variant-not-found') {
      throw new AppError('One or more variants do not belong to this product.', 400);
    }

    if (result.error === 'variant-conflict') {
      throw new AppError('Variant combination already exists.', 409);
    }

    return mapAdminProduct(result.product);
  } catch (error) {
    if (error instanceof AppError) throw error;

    if (error?.code === 'P2002') {
      throw new AppError('Product or variant combination already exists.', 409);
    }

    if (error?.code === 'P2003') {
      throw new AppError('This change conflicts with related product records.', 409);
    }

    throw error;
  }
}
