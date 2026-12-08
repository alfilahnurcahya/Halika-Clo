import { Router } from 'express';
import { listAdminProducts } from '../../controllers/admin-product.controller.js';
import { requireAdmin } from '../../middlewares/auth.middleware.js';
import { validateAdminProductListQuery } from '../../validators/admin-product.validator.js';

const router = Router();

router.get('/', requireAdmin, validateAdminProductListQuery, listAdminProducts);

export default router;
