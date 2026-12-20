import { Router } from 'express';
import { createAdminUser, listAdminUsers, updateAdminUser } from '../../controllers/admin-user.controller.js';
import { requireAdmin, requireOwner } from '../../middlewares/auth.middleware.js';
import { validateAdminUserCreate, validateAdminUserId, validateAdminUserUpdate } from '../../validators/admin-user.validator.js';

const router = Router();

router.use(requireAdmin, requireOwner);
router.get('/', listAdminUsers);
router.post('/', validateAdminUserCreate, createAdminUser);
router.patch('/:id', validateAdminUserId, validateAdminUserUpdate, updateAdminUser);

export default router;
