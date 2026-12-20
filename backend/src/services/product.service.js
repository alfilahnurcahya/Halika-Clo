import * as productRepository from '../repositories/product.repository.js';
import { mapProduct } from '../utils/product.mapper.js';
import { AppError } from '../utils/app-error.js';

function sortProducts(products, sort) {
  const descending = sort.endsWith('_desc');
  const field = sort.startsWith('price_') ? 'price' : 'name';

  return products.sort((left, right) => {
    const comparison = field === 'price'
      ? left.price - right.price
      : left.name.localeCompare(right.name, 'id', { sensitivity: 'base' });
    return (descending ? -comparison : comparison) || left.slug.localeCompare(right.slug);
  });
}

export async function listProducts(query) {
  const records = await productRepository.findCatalogProducts(query);
  const products = sortProducts(records.map(mapProduct), query.sort);
  const total = products.length;
  const start = (query.page - 1) * query.limit;

  return {
    items: products.slice(start, start + query.limit),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
}

export async function getProductBySlug(slug) {
  const product = await productRepository.findCatalogProductBySlug(slug);
  if (!product) throw new AppError('Product not found.', 404);
  return mapProduct(product);
}

export async function getProductFilters() {
  const { categories, variants } = await productRepository.findCatalogFilters();
  return {
    categories,
    sizes: [...new Set(variants.map((variant) => variant.size).filter((value) => value !== null))],
    colors: [...new Set(variants.map((variant) => variant.color).filter((value) => value !== null))],
  };
}
