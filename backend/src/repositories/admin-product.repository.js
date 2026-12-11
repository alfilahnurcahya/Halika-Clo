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

export async function updateAdminProduct({ productId, input, adminUserId }) {
  const prisma = getPrismaClient();

  return prisma.$transaction(async (tx) => {
    // 1. Lock produk agar proses edit bersamaan tidak saling menimpa.
    const products = await tx.$queryRaw`
      SELECT "id"
      FROM "Product"
      WHERE "id" = ${productId}::uuid
      FOR UPDATE
    `;

    if (products.length === 0) {
      return { error: 'product-not-found' };
    }

    // 2. Cari kategori aktif.
    const categories = await tx.category.findMany({
      where: {
        isActive: true,
        name: { equals: input.category, mode: 'insensitive' },
      },
      select: { id: true },
      take: 2,
    });

    if (categories.length === 0) {
      return { error: 'category-not-found' };
    }

    if (categories.length > 1) {
      return { error: 'category-ambiguous' };
    }

    // 3. Lock semua varian produk, termasuk yang nonaktif.
    const existingVariants = await tx.$queryRaw`
      SELECT "id", "size", "color", "stockQuantity", "isActive"
      FROM "ProductVariant"
      WHERE "productId" = ${productId}::uuid
      FOR UPDATE
    `;

    const existingById = new Map(existingVariants.map((variant) => [variant.id, variant]));

    const usedIds = new Set();
    const retainedVariants = [];

    // 4. Cocokkan varian lama dan varian baru.
    for (const variant of input.variants) {
      let existing = null;

      if (variant.id) {
        existing = existingById.get(variant.id);

        if (!existing || usedIds.has(existing.id)) {
          return { error: 'variant-not-found' };
        }
      } else {
        // Jika kombinasi pernah ada, gunakan kembali ID lamanya.
        existing = existingVariants.find((item) => !usedIds.has(item.id) && item.size === variant.size && item.color === variant.color);
      }

      if (existing) {
        usedIds.add(existing.id);

        retainedVariants.push({
          ...variant,
          existingId: existing.id,
          stockBefore: existing.stockQuantity,
        });
      } else {
        retainedVariants.push({
          ...variant,
          existingId: null,
          stockBefore: null,
        });
      }
    }

    // 5. Periksa benturan kombinasi dengan varian yang tidak dipakai.
    const retainedIds = new Set(retainedVariants.filter((variant) => variant.existingId).map((variant) => variant.existingId));

    const unusedVariants = existingVariants.filter((variant) => !retainedIds.has(variant.id));

    const unusedCombinations = new Set(unusedVariants.map((variant) => `${variant.size}|${variant.color ?? ''}`));

    for (const variant of retainedVariants) {
      const key = `${variant.size}|${variant.color ?? ''}`;

      if (unusedCombinations.has(key)) {
        return { error: 'variant-conflict' };
      }
    }

    // 6. Nonaktifkan varian yang dihapus dari formulir.
    const removedVariants = existingVariants.filter((variant) => !usedIds.has(variant.id));

    if (removedVariants.length > 0) {
      await tx.productVariant.updateMany({
        where: {
          id: { in: removedVariants.map((variant) => variant.id) },
          productId,
        },
        data: { isActive: false },
      });
    }

    // 7. Kosongkan sementara size varian lama yang dipertahankan.
    // Prisma String menggunakan PostgreSQL TEXT, sehingga token UUID
    // sementara tidak dibatasi panjang VARCHAR.
    for (const variant of retainedVariants) {
      if (variant.existingId) {
        await tx.productVariant.update({
          where: { id: variant.existingId },
          data: { size: `__TMP_${randomUUID()}` },
        });
      }
    }

    // 8. Perbarui informasi utama produk.
    await tx.product.update({
      where: { id: productId },
      data: {
        name: input.name,
        categoryId: categories[0].id,
        material: input.material,
        basePrice: String(input.price),
        description: input.description,
        coverImageUrl: input.imageUrl,
        status: input.isActive ? 'ACTIVE' : 'DRAFT',
      },
    });

    // 9. Perbarui varian lama atau buat varian baru.
    for (const variant of retainedVariants) {
      if (variant.existingId) {
        await tx.productVariant.update({
          where: { id: variant.existingId },
          data: {
            size: variant.size,
            color: variant.color,
            isActive: true,
            stockQuantity: variant.stock,
          },
        });

        const quantityChange = variant.stock - variant.stockBefore;

        // Catat riwayat hanya jika stok berubah.
        if (quantityChange !== 0) {
          await tx.stockMovement.create({
            data: {
              variantId: variant.existingId,
              adminUserId,
              type: quantityChange > 0 ? 'INCREASE' : 'DECREASE',
              quantityChange,
              stockBefore: variant.stockBefore,
              stockAfter: variant.stock,
              note: 'Stock updated through product edit.',
            },
          });
        }
      } else {
        await tx.productVariant.create({
          data: {
            productId,
            sku: `HAL-${randomUUID().replaceAll('-', '').toUpperCase()}`,
            size: variant.size,
            color: variant.color,
            openingStock: variant.stock,
            stockQuantity: variant.stock,
            soldQuantity: 0,
            priceOverride: null,
            isActive: true,
          },
        });
      }
    }

    // 10. Ambil data terbaru untuk respons API.
    const product = await tx.product.findUnique({
      where: { id: productId },
      include: {
        category: { select: { name: true } },
        variants: {
          orderBy: [{ size: 'asc' }, { color: 'asc' }],
        },
      },
    });

    return { product };
  });
}
