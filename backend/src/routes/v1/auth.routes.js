import { Router } from 'express';
import { login, me } from '../../controllers/auth.controller.js';
import { requireAdmin } from '../../middlewares/auth.middleware.js';
import { limitLoginAttempts } from '../../middlewares/login-rate-limit.js';
import { validateLogin } from '../../validators/auth.validator.js';

const router = Router();

router.post('/login', limitLoginAttempts, validateLogin, login);
router.get('/me', requireAdmin, me);

export default router;
