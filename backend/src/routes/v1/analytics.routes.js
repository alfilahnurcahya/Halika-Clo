import { Router } from 'express';
import { getAnalyticsSummary } from '../../controllers/analytics.controller.js';
import { requireAdmin } from '../../middlewares/auth.middleware.js';
import { validateAnalyticsQuery } from '../../validators/analytics.validator.js';

const router = Router();

router.get('/summary', requireAdmin, validateAnalyticsQuery, getAnalyticsSummary);

export default router;
