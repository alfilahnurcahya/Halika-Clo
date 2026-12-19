import { successResponse } from '../utils/api-response.js';
import * as chatService from '../services/chat.service.js';

function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res)).catch(next);
  };
}

export const createChatSession = asyncHandler(async (req, res) => {
  const session = await chatService.createChatSession();
  res.status(201).json(
    successResponse('Chat session created successfully.', {
      sessionId: session.id,
      createdAt: session.createdAt,
      expiresAt: session.expiresAt,
    }),
  );
});

export const getChatHistory = asyncHandler(async (req, res) => {
  const history = await chatService.getChatHistory(req.validatedChatHistoryQuery);
  const items = history.items.map(({ sessionId, ...message }) => message);
  res.status(200).json(
    successResponse('Chat history retrieved successfully.', {
      items,
      pagination: history.pagination,
    }),
  );
});

export const getAdminChatLogs = asyncHandler(async (req, res) => {
  const result = await chatService.getAdminChatLogs(req.validatedAdminChatLogsQuery);

  res.status(200).json(
    successResponse('Chat logs retrieved successfully.', {
      items: result.items,
      pagination: result.pagination,
    }),
  );
});

export const sendChatMessage = asyncHandler(async (req, res) => {
  const result = await chatService.sendChatMessage(req.validatedChatMessage);
  res.status(200).json(successResponse('Chat message sent successfully.', result));
});
