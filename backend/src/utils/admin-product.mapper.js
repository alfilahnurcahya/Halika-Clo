function toNumber(value) {
  return Number(value.toString());
}

export function mapAdminProduct(product) {
  const variants = product.variants.map((variant) => ({
    id: variant.id,
    size: variant.size,
    color: variant.color,
    imageUrl: variant.imageUrl,
    stock: variant.stockQuantity,
    price: toNumber(variant.priceOverride ?? product.basePrice),
    isActive: variant.isActive,
  }));
  const variantPrices = variants.map((variant) => variant.price);

  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    category: product.category?.name ?? null,
    price: toNumber(product.basePrice),
    imageUrl: product.coverImageUrl,
    description: product.description,
    material: product.material,
    status: product.status,
    isActive: product.status === 'ACTIVE',
    totalStock: variants.reduce((total, variant) => total + variant.stock, 0),
    variants,
  };
}
