import { getPrismaClient } from '../config/database.js';

export async function getAnalyticsData({ startDate, endDate, lowStockThreshold, chartStartDate, chartEndDate }) {
  const prisma = getPrismaClient();

  const activeProductWhere = {
    status: 'ACTIVE',
  };

  const activeVariantWhere = {
    isActive: true,
    product: activeProductWhere,
  };

  const [activeProducts, stockAggregate, lowStockCount, outOfStockCount, lowStockVariants, totalChats, responseAggregate, outOfContext, fallbackCount, intentGroups, productQuestionGroups, chartSessions] = await Promise.all([
    // Jumlah produk aktif.
    prisma.product.count({
      where: activeProductWhere,
    }),

    // Total stok seluruh varian aktif milik produk aktif.
    prisma.productVariant.aggregate({
      where: activeVariantWhere,
      _sum: {
        stockQuantity: true,
      },
    }),

    // Varian stok rendah, tidak termasuk stok nol.
    prisma.productVariant.count({
      where: {
        ...activeVariantWhere,
        stockQuantity: {
          gt: 0,
          lte: lowStockThreshold,
        },
      },
    }),

    // Varian yang stoknya habis.
    prisma.productVariant.count({
      where: {
        ...activeVariantWhere,
        stockQuantity: 0,
      },
    }),

    // Daftar varian stok rendah dan habis.
    prisma.productVariant.findMany({
      where: {
        ...activeVariantWhere,
        stockQuantity: {
          gte: 0,
          lte: lowStockThreshold,
        },
      },
      select: {
        id: true,
        productId: true,
        size: true,
        color: true,
        stockQuantity: true,
        product: {
          select: {
            name: true,
          },
        },
      },
      orderBy: [{ stockQuantity: 'asc' }, { productId: 'asc' }, { size: 'asc' }],
    }),

    // Jumlah sesi chat dalam periode yang dipilih.
    prisma.chatSession.count({
      where: {
        createdAt: {
          gte: startDate,
          lt: endDate,
        },
      },
    }),

    // Rata-rata waktu respons pesan USER.
    prisma.chatMessage.aggregate({
      where: {
        role: 'USER',
        createdAt: {
          gte: startDate,
          lt: endDate,
        },
      },
      _avg: {
        responseTimeMs: true,
      },
    }),

    // Jumlah pertanyaan di luar konteks.
    prisma.chatMessage.count({
      where: {
        role: 'USER',
        intent: {
          in: ['luar_konteks', 'di_luar_konteks'],
        },
        createdAt: {
          gte: startDate,
          lt: endDate,
        },
      },
    }),

    // Jumlah respons ASSISTANT yang memakai alasan fallback.
    prisma.chatMessage.count({
      where: {
        role: 'ASSISTANT',
        llmFallbackReason: {
          not: null,
        },
        createdAt: {
          gte: startDate,
          lt: endDate,
        },
      },
    }),

    // Rekap intent dari pesan USER saja.
    prisma.chatMessage.groupBy({
      by: ['intent'],
      where: {
        role: 'USER',
        intent: {
          not: null,
        },
        createdAt: {
          gte: startDate,
          lt: endDate,
        },
      },
      _count: {
        _all: true,
      },
    }),

    // Jumlah pertanyaan per produk berdasarkan productId.
    prisma.chatMessage.groupBy({
      by: ['productId'],
      where: {
        role: 'USER',
        productId: {
          not: null,
        },
        createdAt: {
          gte: startDate,
          lt: endDate,
        },
      },
      _count: {
        _all: true,
      },
    }),

    // Sesi untuk grafik tujuh hari kalender terakhir.
    prisma.chatSession.findMany({
      where: {
        createdAt: {
          gte: chartStartDate,
          lt: chartEndDate,
        },
      },
      select: {
        createdAt: true,
      },
    }),
  ]);

  // Ambil nama produk untuk hasil pengelompokan pertanyaan.
  const askedProductIds = productQuestionGroups.map((item) => item.productId).filter(Boolean);

  const askedProducts =
    askedProductIds.length > 0
      ? await prisma.product.findMany({
          where: {
            id: {
              in: askedProductIds,
            },
          },
          select: {
            id: true,
            name: true,
          },
        })
      : [];

  const productNameById = new Map(askedProducts.map((product) => [product.id, product.name]));

  const topAsked = productQuestionGroups
    .map((item) => ({
      productId: item.productId,
      name: productNameById.get(item.productId) ?? 'Produk tidak ditemukan',
      askCount: item._count._all,
    }))
    .sort((a, b) => b.askCount - a.askCount || a.name.localeCompare(b.name, 'id'));

  const intents = intentGroups
    .map((item) => ({
      intent: item.intent,
      count: item._count._all,
    }))
    .sort((a, b) => b.count - a.count || a.intent.localeCompare(b.intent));

  return {
    stock: {
      activeProducts,
      totalStock: stockAggregate._sum.stockQuantity ?? 0,
      lowStockVariants: lowStockCount,
      outOfStockVariants: outOfStockCount,
    },

    chat: {
      totalChats,
      avgResponseMs: responseAggregate._avg.responseTimeMs ?? 0,
      outOfContext,
      fallbackCount,
    },

    lowStock: lowStockVariants.map((variant) => ({
      variantId: variant.id,
      productId: variant.productId,
      name: variant.product.name,
      size: variant.size,
      color: variant.color,
      stock: variant.stockQuantity,
    })),

    topAsked,
    intents,

    chartSessions,
  };
}
