function toNumber(value) {
  return Number(value.toString());
}

function mapVariant(variant, basePrice) {
  return {
    id: variant.id,
    size: variant.size,
    color: variant.color,
    imageUrl: variant.imageUrl,
    stock: variant.stockQuantity,
    price: toNumber(variant.priceOverride ?? basePrice),
  };
}

export function mapProduct(product) {
  const variants = product.variants.map((variant) => mapVariant(variant, product.basePrice));
  const prices = variants.map((variant) => variant.price);

  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    category: product.category?.name ?? null,
    price: Math.min(...prices),
    imageUrl: product.coverImageUrl,
    description: product.description,
    model: product.model,
    motif: product.motif,
    material: product.material,
    totalStock: variants.reduce((total, variant) => total + variant.stock, 0),
    variants,
  };
}
