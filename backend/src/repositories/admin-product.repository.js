import { getPrismaClient } from '../config/database.js';
import { randomUUID } from 'node:crypto';

export function findAdminProducts({ limit }) {
  return getPrismaClient().product.findMany({
    // Admins need every product status and every variant, including inactive variants.
    take: limit,
    orderBy: [{ name: 'asc' }, { slug: 'asc' }],
    include: {
      category: { select: { name: true } },
      variants: {
        orderBy: [{ size: 'asc' }, { color: 'asc' }],
      },
    },
  });
}

export function createAdminProduct({ input, slugBase }) {
  const prisma = getPrismaClient();

  return prisma.$transaction(async (tx) => {
    const categories = await tx.category.findMany({
      where: { isActive: true, name: { equals: input.category, mode: 'insensitive' } },
      select: { id: true },
      take: 2,
    });

    if (categories.length === 0) return { error: 'category-not-found' };
    if (categories.length > 1) return { error: 'category-ambiguous' };

    let slug = slugBase;
    let suffix = 2;
    while (await tx.product.findUnique({ where: { slug }, select: { id: true } })) {
      if (suffix > 1000) return { error: 'slug-conflict' };
      slug = `${slugBase}-${suffix}`;
      suffix += 1;
    }

    const product = await tx.product.create({
      data: {
        name: input.name,
        slug,
        categoryId: categories[0].id,
        description: input.description,
        material: input.material,
        basePrice: String(input.price),
        coverImageUrl: input.imageUrl,
        status: input.isActive ? 'ACTIVE' : 'DRAFT',
        variants: {
          create: input.variants.map((variant) => ({
            sku: `HAL-${randomUUID().replaceAll('-', '').toUpperCase()}`,
            size: variant.size,
            color: variant.color,
            openingStock: variant.stock,
            stockQuantity: variant.stock,
            soldQuantity: 0,
            priceOverride: null,
          })),
        },
      },
      include: {
        category: { select: { name: true } },
        variants: { orderBy: [{ size: 'asc' }, { color: 'asc' }] },
      },
    });

    return { product };
  });
}
