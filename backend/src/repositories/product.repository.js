import { getPrismaClient } from '../config/database.js';

function buildVariantMatch(query = {}) {
  const variantWhere = { isActive: true };

  if (query.size) {
    variantWhere.size = { equals: query.size, mode: 'insensitive' };
  }
  if (query.color) {
    variantWhere.color = { equals: query.color, mode: 'insensitive' };
  }
  if (query.inStock === true) {
    variantWhere.stockQuantity = { gt: 0 };
  } else if (query.inStock === false) {
    variantWhere.stockQuantity = 0;
  }

  return variantWhere;
}

function buildProductWhere(query = {}) {
  // Category is optional in the schema. Uncategorised products remain public,
  // while products linked to a category are public only when it is active.
  const categoryWhere = query.category
    ? { category: { is: { isActive: true, slug: query.category } } }
    : {
        OR: [
          { categoryId: null },
          { category: { is: { isActive: true } } },
        ],
      };

  return {
    status: 'ACTIVE',
    ...categoryWhere,
    variants: { some: buildVariantMatch(query) },
    ...(query.search ? { name: { contains: query.search, mode: 'insensitive' } } : {}),
  };
}

const activeVariantInclude = {
  where: { isActive: true },
  orderBy: [{ size: 'asc' }, { color: 'asc' }],
};

export async function findCatalogProducts(query) {
  return getPrismaClient().product.findMany({
    where: buildProductWhere(query),
    include: {
      category: { select: { id: true, name: true, slug: true } },
      variants: activeVariantInclude,
    },
  });
}

export async function findCatalogProductBySlug(slug) {
  return getPrismaClient().product.findFirst({
    where: { ...buildProductWhere(), slug },
    include: {
      category: { select: { id: true, name: true, slug: true } },
      variants: activeVariantInclude,
    },
  });
}

export async function findCatalogFilters() {
  const prisma = getPrismaClient();
  const activeCatalogProduct = {
    isActive: true,
    product: {
      is: {
        status: 'ACTIVE',
        OR: [
          { categoryId: null },
          { category: { is: { isActive: true } } },
        ],
      },
    },
  };

  const [categories, variants] = await Promise.all([
    prisma.category.findMany({
      where: { isActive: true },
      select: { id: true, name: true, slug: true },
      orderBy: { name: 'asc' },
    }),
    prisma.productVariant.findMany({
      where: activeCatalogProduct,
      select: { size: true, color: true },
      orderBy: [{ size: 'asc' }, { color: 'asc' }],
    }),
  ]);

  return { categories, variants };
}

