import { Router } from 'express';
import { archiveAdminProduct, listAdminProducts } from '../../controllers/admin-product.controller.js';
import { requireAdmin } from '../../middlewares/auth.middleware.js';
import { validateAdminProductListQuery } from '../../validators/admin-product.validator.js';
import { validateProductId } from '../../validators/product-update.validator.js';

const router = Router();

router.get('/', requireAdmin, validateAdminProductListQuery, listAdminProducts);
router.patch('/:id/archive', requireAdmin, validateProductId, archiveAdminProduct);

export default router;
