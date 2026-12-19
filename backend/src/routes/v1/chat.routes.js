import { Router } from 'express';
import { createChatSession, getAdminChatLogs, getChatHistory, sendChatMessage } from '../../controllers/chat.controller.js';
import { requireAdmin } from '../../middlewares/auth.middleware.js';
import { validateAdminChatLogsRequest, validateChatHistoryRequest, validateSendChatMessageRequest } from '../../validators/chat.validator.js';
const router = Router();
router.get('/logs', requireAdmin, validateAdminChatLogsRequest, getAdminChatLogs);
router.post('/', validateSendChatMessageRequest, sendChatMessage);
router.post('/sessions', createChatSession);
router.get('/sessions/:sessionId/messages', validateChatHistoryRequest, getChatHistory);

export default router;
