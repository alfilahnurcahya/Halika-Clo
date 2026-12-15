import { getPrismaClient } from '../config/database.js';

export async function findActiveAiCatalogVariants() {
  return getPrismaClient().productVariant.findMany({
    where: {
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
    },
    select: {
      id: true,
      productId: true,
      sourceId: true,
      size: true,
      color: true,
      colorIsDummy: true,
      stockQuantity: true,
      priceOverride: true,
      product: {
        select: {
          id: true,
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
          status: true,
        },
      },
    },
    orderBy: [
      { product: { name: 'asc' } },
      { color: 'asc' },
      { size: 'asc' },
    ],
  });
}