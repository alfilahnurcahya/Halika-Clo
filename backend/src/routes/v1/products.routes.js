import { Router } from 'express';
import { getProductBySlug, getProductFilters, listProducts } from '../../controllers/product.controller.js';
import { validateProductListQuery, validateProductSlug } from '../../validators/product.validator.js';
import { createAdminProduct } from '../../controllers/admin-product.controller.js';
import { requireAdmin } from '../../middlewares/auth.middleware.js';
import { deleteAdminProduct, updateAdminProduct } from '../../controllers/admin-product.controller.js';
import { validateProductId, validateProductUpdate } from '../../validators/product-update.validator.js';
import { validateProductCreate } from '../../validators/product-create.validator.js';
import { updateAdminProductStock } from '../../controllers/stock.controller.js';
import { validateStockUpdate } from '../../validators/stock.validator.js';

const router = Router();

router.get('/', validateProductListQuery, listProducts);
router.post('/', requireAdmin, validateProductCreate, createAdminProduct);
router.get('/filters', getProductFilters);
router.put('/:id', requireAdmin, validateProductId, validateProductUpdate, updateAdminProduct);
router.delete('/:id', requireAdmin, validateProductId, deleteAdminProduct);
router.get('/:slug', validateProductSlug, getProductBySlug);
router.patch('/:id/variants/:variantId/stock', requireAdmin, validateStockUpdate, updateAdminProductStock);

export default router;
