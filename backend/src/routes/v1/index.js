import { Router } from 'express';
import healthRoutes from '../health.routes.js';
import authRoutes from './auth.routes.js';
import adminProductRoutes from './admin-products.routes.js';
import chatRoutes from './chat.routes.js';
import productRoutes from './products.routes.js';
import adminUserRoutes from './admin-users.routes.js';
import { getReadiness } from '../../controllers/health.controller.js';
import analyticsRoutes from './analytics.routes.js';

const router = Router();

router.use('/health', healthRoutes);
router.get('/ready', getReadiness);
router.use('/auth', authRoutes);
router.use('/admin/products', adminProductRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/admin/users', adminUserRoutes);
router.use('/chat', chatRoutes);
router.use('/products', productRoutes);

export default router;
