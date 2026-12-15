import { Router } from 'express';
import { createChatSession, getChatHistory } from '../../controllers/chat.controller.js';
import { validateChatHistoryRequest } from '../../validators/chat.validator.js';

const router = Router();

router.post('/sessions', createChatSession);
router.get('/sessions/:sessionId/messages', validateChatHistoryRequest, getChatHistory);

export default router;