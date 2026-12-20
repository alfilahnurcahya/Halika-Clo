import { findActiveAiCatalogProducts } from '../repositories/ai-catalog.repository.js';
import { AppError } from '../utils/app-error.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function invalidCatalog() {
  throw new AppError('AI catalog contains invalid product data.', 500);
}

function requiredText(value) {
  if (typeof value !== 'string' || value.trim().length === 0) invalidCatalog();
  return value.trim();
}

function nullableText(value, isDummy = false) {
  if (isDummy || value === null || value === undefined) return null;
  if (typeof value !== 'string') invalidCatalog();
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
}

function validateUuid(value) {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

export function mapAiCatalogProducts(products) {
  if (!Array.isArray(products)) invalidCatalog();

  const seenVariantIds = new Set();
  const catalog = [];

  for (const product of products) {
    if (!product || !validateUuid(product.id)) invalidCatalog();

    const productName = requiredText(product.name);
    const category = requiredText(product.category?.name);
    if (!Array.isArray(product.variants)) invalidCatalog();

    const model = nullableText(product.model, product.modelIsDummy === true);
    const motif = nullableText(product.motif, product.motifIsDummy === true);
    const material = nullableText(product.material, product.materialIsDummy === true);

    for (const variant of product.variants) {
      if (!variant
        || !validateUuid(variant.id)
        || variant.productId !== product.id
        || seenVariantIds.has(variant.id)
        || !Number.isInteger(variant.stockQuantity)
        || variant.stockQuantity < 0) {
        invalidCatalog();
      }
      seenVariantIds.add(variant.id);

      const color = nullableText(variant.color, variant.colorIsDummy === true);
      const size = nullableText(variant.size);
      const sourceName = nullableText(variant.sourceProductName);
      const variantName = sourceName || [productName, color, size].filter(Boolean).join(' ');

      catalog.push({
        productId: product.id,
        variantId: variant.id,
        productName,
        variantName: requiredText(variantName),
        category,
        stock: variant.stockQuantity,
        color,
        size,
        model,
        motif,
        material,
      });
    }
  }

  return catalog;
}

// Return one API Contract V2 item per active variant. Product and variant UUIDs
// are preserved as separate IDs; source mapping IDs remain internal metadata.
export async function getAiCatalogProducts() {
  const products = await findActiveAiCatalogProducts();
  return mapAiCatalogProducts(products);
}
