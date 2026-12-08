import { Router } from 'express';
import healthRoutes from '../health.routes.js';
import authRoutes from './auth.routes.js';
import adminProductRoutes from './admin-products.routes.js';
import productRoutes from './products.routes.js';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/admin/products', adminProductRoutes);
router.use('/products', productRoutes);

export default router;
