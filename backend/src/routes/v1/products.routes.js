import { Router } from 'express';
import { getProductBySlug, getProductFilters, listProducts } from '../../controllers/product.controller.js';
import { validateProductListQuery, validateProductSlug } from '../../validators/product.validator.js';
import { createAdminProduct } from '../../controllers/admin-product.controller.js';
import { requireAdmin } from '../../middlewares/auth.middleware.js';
import { validateProductCreate } from '../../validators/product-create.validator.js';

const router = Router();

router.get('/', validateProductListQuery, listProducts);
router.post('/', requireAdmin, validateProductCreate, createAdminProduct);
router.get('/filters', getProductFilters);
router.get('/:slug', validateProductSlug, getProductBySlug);

export default router;
