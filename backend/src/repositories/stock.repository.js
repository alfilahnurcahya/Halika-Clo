import { getPrismaClient } from '../config/database.js';

export async function updateVariantStock({ productId, variantId, adminUserId, stock }) {
  const prisma = getPrismaClient();

  return prisma.$transaction(async (tx) => {
    // Lock baris varian agar perubahan stok bersamaan tetap konsisten.
    const variants = await tx.$queryRaw`
      SELECT "id", "productId", "stockQuantity"
      FROM "ProductVariant"
      WHERE "id" = ${variantId}::uuid
        AND "productId" = ${productId}::uuid
      FOR UPDATE
    `;

    if (variants.length === 0) {
      return { error: 'variant-not-found' };
    }

    const variant = variants[0];
    const stockBefore = variant.stockQuantity;
    const quantityChange = stock - stockBefore;

    // Tidak perlu membuat riwayat jika stok tidak berubah.
    if (quantityChange !== 0) {
      await tx.productVariant.update({
        where: { id: variantId },
        data: { stockQuantity: stock },
      });

      await tx.stockMovement.create({
        data: {
          variantId,
          adminUserId,
          type: quantityChange > 0 ? 'INCREASE' : 'DECREASE',
          quantityChange,
          stockBefore,
          stockAfter: stock,
          note: 'Stock updated by admin.',
        },
      });
    }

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
