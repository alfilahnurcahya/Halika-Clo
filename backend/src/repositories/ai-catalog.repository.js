import { getPrismaClient } from '../config/database.js';

function toNumberOrNull(value) {
  return value === null || value === undefined ? null : Number(value);
}

function mapAiCatalogVariantRecord(record, product) {
  const effectivePrice = record.priceOverride ?? product.basePrice;

  return {
    id: record.id,
    productId: record.productId,
    sourceId: record.sourceId,
    sourceProductName: record.sourceProductName,
    size: record.size,
    color: record.color,
    colorIsDummy: record.colorIsDummy,
    stockQuantity: record.stockQuantity,
    priceOverride: toNumberOrNull(record.priceOverride),
    effectivePrice: Number(effectivePrice),
  };
}

// Keep database UUIDs and source identifiers in distinct fields. Missing
// source identifiers remain null; this mapper never fabricates identifiers.
export function mapAiCatalogProduct(record) {
  const product = {
    id: record.id,
    sourceProductId: record.sourceProductId,
    name: record.name,
    category: record.category
      ? { id: record.category.id, name: record.category.name, slug: record.category.slug }
      : null,
    model: record.model,
    motif: record.motif,
    material: record.material,
    modelIsDummy: record.modelIsDummy,
    motifIsDummy: record.motifIsDummy,
    materialIsDummy: record.materialIsDummy,
    basePrice: Number(record.basePrice),
  };

  return {
    ...product,
    variants: record.variants.map((variant) => mapAiCatalogVariantRecord(variant, record)),
  };
}

const activeProductWhere = {
  status: 'ACTIVE',
  OR: [{ categoryId: null }, { category: { is: { isActive: true } } }],
};

const activeVariantSelect = {
  id: true,
  productId: true,
  sourceId: true,
  sourceProductName: true,
  size: true,
  color: true,
  colorIsDummy: true,
  stockQuantity: true,
  priceOverride: true,
};

const activeProductSelect = {
  id: true,
  sourceProductId: true,
  name: true,
  category: {
    select: {
      id: true,
      name: true,
      slug: true,
    },
  },
  model: true,
  motif: true,
  material: true,
  modelIsDummy: true,
  motifIsDummy: true,
  materialIsDummy: true,
  basePrice: true,
  variants: {
    where: { isActive: true },
    select: activeVariantSelect,
    orderBy: [{ color: 'asc' }, { size: 'asc' }],
  },
};

// Includes active products even when they currently have no active variants.
export async function findActiveAiCatalogProducts() {
  const products = await getPrismaClient().product.findMany({
    where: activeProductWhere,
    select: activeProductSelect,
    orderBy: { name: 'asc' },
  });

  // No stockQuantity filter: zero-stock variants remain available to AI as
  // current catalog facts instead of disappearing from the catalog context.
  return products.map(mapAiCatalogProduct);
}

// Retain the existing variant-oriented repository entry point for consumers
// that need one row per variant; product identities remain separately mapped.
export async function findActiveAiCatalogVariants() {
  const products = await findActiveAiCatalogProducts();
  return products.flatMap(({ variants, ...product }) => variants.map((variant) => ({
    product,
    variant,
    effectivePrice: variant.effectivePrice,
  })));
}
