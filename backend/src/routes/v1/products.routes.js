import { Router } from 'express';
import { getProductBySlug, getProductFilters, listProducts } from '../../controllers/product.controller.js';
import { validateProductListQuery, validateProductSlug } from '../../validators/product.validator.js';

const router = Router();

router.get('/', validateProductListQuery, listProducts);
router.get('/filters', getProductFilters);
router.get('/:slug', validateProductSlug, getProductBySlug);

export default router;
