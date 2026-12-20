import { AppError } from '../utils/app-error.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const ALLOWED_FIELDS = new Set(['name', 'category', 'material', 'price', 'description', 'imageUrl', 'isActive', 'variants']);

const ALLOWED_VARIANT_FIELDS = new Set(['id', 'size', 'color', 'stock', 'imageUrl']);
const ALLOWED_SIZES = new Set(['XS', 'S', 'M', 'L', 'XL', 'XXL', 'All Size']);
const MAX_PRICE = 9_999_999_999;
const MAX_INT = 2_147_483_647;

function addError(errors, field, message) {
  errors.push({ field, message });
}

export function validateProductId(req, res, next) {
  if (!UUID_PATTERN.test(req.params.id)) {
    return next(new AppError('Invalid product ID.', 400));
  }
  return next();
}

export function validateProductUpdate(req, res, next) {
  try {
    const body = req.body;
    const errors = [];

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new AppError('Validation failed.', 400, [{ field: 'body', message: 'Body harus berupa object JSON.' }]);
    }

    for (const field of Object.keys(body)) {
      if (!ALLOWED_FIELDS.has(field)) {
        addError(errors, field, 'Field tidak dikenal.');
      }
    }

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (name.length < 3) addError(errors, 'name', 'Nama produk minimal 3 karakter.');
    else if (name.length > 200) addError(errors, 'name', 'Nama produk maksimal 200 karakter.');

    const category = typeof body.category === 'string' ? body.category.trim() : '';
    if (!category) addError(errors, 'category', 'Kategori wajib dipilih.');
    else if (category.length > 100) addError(errors, 'category', 'Nama kategori terlalu panjang.');

    const material = typeof body.material === 'string' ? body.material.trim() : '';
    if (material.length < 2) addError(errors, 'material', 'Bahan wajib diisi minimal 2 karakter.');
    else if (material.length > 200) addError(errors, 'material', 'Bahan maksimal 200 karakter.');

    if (!Number.isSafeInteger(body.price) || body.price < 1000 || body.price > MAX_PRICE) {
      addError(errors, 'price', 'Harga harus berupa bilangan bulat minimal Rp1.000 dan sesuai batas database.');
    }

    let description = null;
    if (body.description !== undefined && body.description !== null) {
      if (typeof body.description !== 'string') {
        addError(errors, 'description', 'Deskripsi harus berupa teks.');
      } else {
        description = body.description.trim() || null;
        if (description && description.length > 2000) {
          addError(errors, 'description', 'Deskripsi maksimal 2000 karakter.');
        }
      }
    }

    let imageUrl = null;
    if (body.imageUrl !== undefined && body.imageUrl !== null) {
      if (typeof body.imageUrl !== 'string') {
        addError(errors, 'imageUrl', 'URL foto harus berupa teks.');
      } else {
        const value = body.imageUrl.trim();
        if (value) {
          try {
            const parsedUrl = new URL(value);
            if (!['http:', 'https:'].includes(parsedUrl.protocol) || !parsedUrl.hostname) {
              throw new Error();
            }
            imageUrl = parsedUrl.toString();
          } catch {
            addError(errors, 'imageUrl', 'URL foto harus berupa URL HTTP atau HTTPS yang valid.');
          }
        }
      }
    }

    if (typeof body.isActive !== 'boolean') {
      addError(errors, 'isActive', 'Status tampil harus berupa boolean.');
    }

    const variants = [];
    if (!Array.isArray(body.variants) || body.variants.length === 0) {
      addError(errors, 'variants', 'Tambahkan minimal satu varian stok.');
    } else {
      const seen = new Set();
      const seenIds = new Set();

      body.variants.forEach((variant, index) => {
        const prefix = `variants.${index}`;

        if (!variant || typeof variant !== 'object' || Array.isArray(variant)) {
          addError(errors, prefix, 'Varian harus berupa object.');
          return;
        }

        for (const field of Object.keys(variant)) {
          if (!ALLOWED_VARIANT_FIELDS.has(field)) {
            addError(errors, `${prefix}.${field}`, 'Field varian tidak dikenal.');
          }
        }

        let id;
        if (variant.id !== undefined) {
          if (typeof variant.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(variant.id)) {
            addError(errors, `${prefix}.id`, 'ID varian tidak valid.');
          } else {
            id = variant.id;
            if (seenIds.has(id)) addError(errors, `${prefix}.id`, 'ID varian tidak boleh duplikat.');
            seenIds.add(id);
          }
        }

        const size = typeof variant.size === 'string' ? variant.size.trim() : '';
        if (!ALLOWED_SIZES.has(size)) {
          addError(errors, `${prefix}.size`, 'Ukuran tidak tersedia.');
        }

        const color = typeof variant.color === 'string' ? variant.color.trim() : '';
        if (color.length < 2) {
          addError(errors, `${prefix}.color`, 'Warna wajib diisi minimal 2 karakter.');
        } else if (color.length > 100) {
          addError(errors, `${prefix}.color`, 'Nama warna maksimal 100 karakter.');
        }

        let variantImageUrl = null;

        if (variant.imageUrl !== undefined && variant.imageUrl !== null) {
          if (typeof variant.imageUrl !== 'string') {
            addError(errors, `${prefix}.imageUrl`, 'URL foto varian harus berupa teks.');
          } else {
            const normalizedImageUrl = variant.imageUrl.trim();

            if (normalizedImageUrl) {
              try {
                const parsedUrl = new URL(normalizedImageUrl);

                if (!['http:', 'https:'].includes(parsedUrl.protocol) || !parsedUrl.hostname) {
                  throw new Error();
                }

                variantImageUrl = parsedUrl.toString();
              } catch {
                addError(errors, `${prefix}.imageUrl`, 'URL foto varian harus berupa URL HTTP atau HTTPS yang valid.');
              }
            }
          }
        }

        if (!Number.isSafeInteger(variant.stock) || variant.stock < 0 || variant.stock > MAX_INT) {
          addError(errors, `${prefix}.stock`, 'Stok harus berupa bilangan bulat 0 atau lebih.');
        }

        const key = `${size.toLowerCase()}|${color.toLowerCase()}`;
        if (seen.has(key)) {
          addError(errors, `${prefix}.color`, 'Kombinasi ukuran dan warna tidak boleh duplikat.');
        }
        seen.add(key);

        variants.push({ id, size, color, stock: variant.stock, imageUrl: variantImageUrl });
      });
      validateColorImages(variants, errors);
    }

    if (errors.length > 0) {
      throw new AppError('Validation failed.', 400, errors);
    }

    req.validatedProductUpdate = {
      name,
      category,
      material,
      price: body.price,
      description,
      imageUrl,
      isActive: body.isActive,
      variants,
    };

    return next();
  } catch (error) {
    return next(error);
  }
}

function validateColorImages(variants, errors) {
  const imageByColor = new Map();
  variants.forEach((variant, index) => {
    const colorKey = variant.color.trim().toLowerCase();
    if (imageByColor.has(colorKey) && imageByColor.get(colorKey) !== variant.imageUrl) {
      addError(errors, `variants.${index}.imageUrl`, 'Semua ukuran dengan warna yang sama harus menggunakan URL foto yang sama.');
    } else {
      imageByColor.set(colorKey, variant.imageUrl);
    }
  });
}
