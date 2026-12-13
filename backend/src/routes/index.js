import { Router } from 'express';
import healthRoutes from './health.routes.js';
import v1Routes from './v1/index.js';
import { getReadiness } from '../controllers/health.controller.js';

const router = Router();

router.use('/v1', v1Routes);
router.use('/health', healthRoutes);
router.get('/ready', getReadiness);

export default router;
