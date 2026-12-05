import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { disconnectDatabase, getPrismaClient } from '../src/config/database.js';

const seedFile = fileURLToPath(new URL('./seed-data/halika-clo-seed-data.json', import.meta.url));
const initialProductStatus = 'DRAFT';

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function slugify(value) {
  return value
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function productSlug(product) {
  const base = slugify(product.name) || 'product';
  return `${base}-${product.mappingId.toLowerCase()}`;
}

function validateSeedData(data) {
  assert(Array.isArray(data.products), 'Seed JSON must contain a products array.');
  assert(Array.isArray(data.variants), 'Seed JSON must contain a variants array.');
  assert(data.products.length === 34, `Expected 34 products, received ${data.products.length}.`);
  assert(data.variants.length === 63, `Expected 63 variants, received ${data.variants.length}.`);

  const productIds = new Set();
  const generatedProductSlugs = new Set();
  const categorySlugs = new Set();
  const categoryNames = new Set();
  const expectedProductIds = new Set(Array.from({ length: 34 }, (_, index) => `PRD${String(index + 1).padStart(3, '0')}`));

  for (const product of data.products) {
    assert(typeof product.mappingId === 'string' && expectedProductIds.has(product.mappingId), `Unexpected product mappingId: ${product.mappingId}.`);
    assert(!productIds.has(product.mappingId), `Duplicate product mappingId: ${product.mappingId}.`);
    productIds.add(product.mappingId);

    assert(typeof product.name === 'string' && product.name.length > 0, `Product ${product.mappingId} has no name.`);
    assert(typeof product.categoryName === 'string' && product.categoryName.length > 0, `Product ${product.mappingId} has no categoryName.`);
    assert((typeof product.basePrice === 'number' || (typeof product.basePrice === 'string' && product.basePrice.trim() !== '')) && Number.isFinite(Number(product.basePrice)) && Number(product.basePrice) >= 0, `Product ${product.mappingId} has an invalid basePrice.`);
    for (const key of ['model', 'motif', 'material']) {
      assert(product[key] === null || typeof product[key] === 'string', `Product ${product.mappingId} has an invalid ${key}.`);
    }
    if (Object.hasOwn(product, 'description')) {
      assert(product.description === null || typeof product.description === 'string', `Product ${product.mappingId} has an invalid description.`);
    }
    for (const key of ['modelIsDummy', 'motifIsDummy', 'materialIsDummy']) {
      assert(typeof product[key] === 'boolean', `Product ${product.mappingId} has an invalid ${key}.`);
    }

    const slug = productSlug(product);
    assert(!generatedProductSlugs.has(slug), `Generated product slug is duplicated: ${slug}.`);
    generatedProductSlugs.add(slug);

    const categorySlug = slugify(product.categoryName);
    assert(categorySlug.length > 0, `Category ${product.categoryName} cannot produce a slug.`);
    categoryNames.add(product.categoryName);
    categorySlugs.add(categorySlug);
  }

  assert(categoryNames.size === categorySlugs.size, 'Different category names produce a duplicate slug.');

  const sourceIds = new Set();
  const expectedSourceIds = new Set(Array.from({ length: 63 }, (_, index) => `P${String(index + 1).padStart(3, '0')}`));

  for (const variant of data.variants) {
    assert(typeof variant.sourceId === 'string' && expectedSourceIds.has(variant.sourceId), `Unexpected variant sourceId: ${variant.sourceId}.`);
    assert(!sourceIds.has(variant.sourceId), `Duplicate variant sourceId: ${variant.sourceId}.`);
    sourceIds.add(variant.sourceId);

    assert(variant.sku === `HAL-${variant.sourceId}`, `SKU does not match sourceId ${variant.sourceId}.`);
    assert(productIds.has(variant.productMappingId), `Variant ${variant.sourceId} references an unknown product mappingId.`);
    assert(typeof variant.size === 'string' && variant.size.length > 0, `Variant ${variant.sourceId} has an invalid size.`);
    assert(variant.color === null || typeof variant.color === 'string', `Variant ${variant.sourceId} has an invalid color.`);
    assert(Number.isInteger(variant.openingStock) && variant.openingStock >= 0, `Variant ${variant.sourceId} has invalid openingStock.`);
    assert(Number.isInteger(variant.soldQuantity) && variant.soldQuantity >= 0, `Variant ${variant.sourceId} has invalid soldQuantity.`);
    assert(Number.isInteger(variant.stockQuantity) && variant.stockQuantity >= 0, `Variant ${variant.sourceId} has invalid stockQuantity.`);
    assert(variant.priceOverride === null || ((typeof variant.priceOverride === 'number' || (typeof variant.priceOverride === 'string' && variant.priceOverride.trim() !== '')) && Number.isFinite(Number(variant.priceOverride)) && Number(variant.priceOverride) >= 0), `Variant ${variant.sourceId} has invalid priceOverride.`);
    assert(variant.colorIsDummy === false, `Variant ${variant.sourceId} is expected to keep colorIsDummy false.`);
    assert(variant.imageUrl === null, `Variant ${variant.sourceId} is expected to retain a null imageUrl.`);
  }

  assert(sourceIds.size === 63, `Expected 63 unique sourceIds, received ${sourceIds.size}.`);
  assert(sourceIds.size === expectedSourceIds.size && [...expectedSourceIds].every((sourceId) => sourceIds.has(sourceId)), 'Variant sourceIds must cover P001 through P063 exactly.');

  for (const product of data.products) {
    const listedSourceIds = [...(product.sourceIds ?? [])].sort();
    const variantSourceIds = data.variants
      .filter((variant) => variant.productMappingId === product.mappingId)
      .map((variant) => variant.sourceId)
      .sort();
    assert(JSON.stringify(listedSourceIds) === JSON.stringify(variantSourceIds), `Product ${product.mappingId} sourceIds do not match its variants.`);
  }

  return {
    productCount: data.products.length,
    variantCount: data.variants.length,
    categoryCount: categoryNames.size,
    uniqueSourceIdCount: sourceIds.size,
  };
}

async function main() {
  const data = JSON.parse(await readFile(seedFile, 'utf8'));
  const summary = validateSeedData(data);

  if (process.argv.includes('--validate-only')) {
    console.log('Seed data validation passed:', summary);
    return;
  }

  const prisma = getPrismaClient();
  const seededProducts = new Map();
  const seededCategories = new Map();

  try {
    await prisma.$transaction(async (tx) => {
      for (const categoryName of new Set(data.products.map((product) => product.categoryName))) {
        const slug = slugify(categoryName);
        const category = await tx.category.upsert({
          where: { slug },
          create: { name: categoryName, slug },
          update: { name: categoryName },
        });
        seededCategories.set(categoryName, category.id);
      }

      for (const product of data.products) {
        const slug = productSlug(product);
        const categoryId = seededCategories.get(product.categoryName);
        const sourceFields = {
          name: product.name,
          slug,
          model: product.model,
          motif: product.motif,
          material: product.material,
          modelIsDummy: product.modelIsDummy,
          motifIsDummy: product.motifIsDummy,
          materialIsDummy: product.materialIsDummy,
          basePrice: String(product.basePrice),
          category: { connect: { id: categoryId } },
        };
        const createFields = {
          ...sourceFields,
          description: product.description ?? null,
          status: initialProductStatus,
          coverImageUrl: null,
        };
        const updateFields = { ...sourceFields };
        if (Object.hasOwn(product, 'description')) updateFields.description = product.description;

        const savedProduct = await tx.product.upsert({
          where: { slug },
          create: createFields,
          update: updateFields,
        });
        seededProducts.set(product.mappingId, savedProduct.id);
      }

      for (const variant of data.variants) {
        const productId = seededProducts.get(variant.productMappingId);
        const variantFields = {
          sku: variant.sku,
          sourceId: variant.sourceId,
          size: variant.size,
          color: variant.color,
          imageUrl: variant.imageUrl,
          colorIsDummy: variant.colorIsDummy,
          priceOverride: variant.priceOverride === null ? null : String(variant.priceOverride),
          openingStock: variant.openingStock,
          soldQuantity: variant.soldQuantity,
          stockQuantity: variant.stockQuantity,
          product: { connect: { id: productId } },
        };
        await tx.productVariant.upsert({
          where: { sourceId: variant.sourceId },
          create: { ...variantFields, isActive: true },
          update: variantFields,
        });
      }
    }, { maxWait: 10_000, timeout: 120_000 });

    console.log('Seed completed:', summary);
  } finally {
    await disconnectDatabase();
  }
}

main().catch(async (error) => {
  const databaseUrl = process.env.DATABASE_URL;
  const safeMessage = String(error.message).replaceAll(databaseUrl ?? '', '[DATABASE_URL redacted]');
  console.error(`Seed failed: ${safeMessage}`);
  await disconnectDatabase();
  process.exitCode = 1;
});
