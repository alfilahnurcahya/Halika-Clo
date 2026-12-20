$ErrorActionPreference = 'Stop'
$backendRoot = 'D:\ASAH DICODING\halika_clo-backend\backend'

$controller = @'
import { successResponse } from '../utils/api-response.js';
import * as chatService from '../services/chat.service.js';

function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res)).catch(next);
  };
}

export const createChatSession = asyncHandler(async (req, res) => {
  const session = await chatService.createChatSession();
  res.status(201).json(successResponse('Chat session created successfully.', {
    sessionId: session.id,
    createdAt: session.createdAt,
    expiresAt: session.expiresAt,
  }));
});

export const getChatHistory = asyncHandler(async (req, res) => {
  const history = await chatService.getChatHistory(req.validatedChatHistoryQuery);
  const items = history.items.map(({ sessionId, ...message }) => message);
  res.status(200).json(successResponse('Chat history retrieved successfully.', {
    items,
    pagination: history.pagination,
  }));
});
'@

$routes = @'
import { Router } from 'express';
import { createChatSession, getChatHistory } from '../../controllers/chat.controller.js';
import { validateChatHistoryRequest } from '../../validators/chat.validator.js';

const router = Router();

router.post('/sessions', createChatSession);
router.get('/sessions/:sessionId/messages', validateChatHistoryRequest, getChatHistory);

export default router;
'@

$validator = @'
import { AppError } from '../utils/app-error.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_LIMIT = 100;

function parsePositiveInteger(value, field, fallback, maximum = Number.MAX_SAFE_INTEGER) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    throw new AppError(`${field} must be a positive integer.`, 400);
  }

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed > maximum) {
    throw new AppError(`${field} is outside the supported range.`, 400);
  }
  return parsed;
}

export function validateChatHistoryRequest(req, res, next) {
  try {
    if (typeof req.params.sessionId !== 'string' || !UUID_PATTERN.test(req.params.sessionId)) {
      throw new AppError('sessionId must be a valid UUID.', 400);
    }

    req.validatedChatHistoryQuery = {
      sessionId: req.params.sessionId,
      page: parsePositiveInteger(req.query.page, 'page', 1),
      limit: parsePositiveInteger(req.query.limit, 'limit', 20, MAX_LIMIT),
    };
    return next();
  } catch (error) {
    return next(error);
  }
}
'@

$routesIndexPath = Join-Path $backendRoot 'src/routes/v1/index.js'
$routesIndex = [System.IO.File]::ReadAllText($routesIndexPath)
$importAnchor = "import productRoutes from './products.routes.js';"
if (([regex]::Matches($routesIndex, [regex]::Escape($importAnchor))).Count -ne 1) { throw 'Could not find the v1 product route import exactly once.' }
$routesIndex = $routesIndex.Replace($importAnchor, "import chatRoutes from './chat.routes.js';`r`n$importAnchor")
$mountAnchor = "router.use('/products', productRoutes);"
if (([regex]::Matches($routesIndex, [regex]::Escape($mountAnchor))).Count -ne 1) { throw 'Could not find the v1 product route mount exactly once.' }
$routesIndex = $routesIndex.Replace($mountAnchor, "router.use('/chat', chatRoutes);`r`n$mountAnchor")

[System.IO.File]::WriteAllText((Join-Path $backendRoot 'src/controllers/chat.controller.js'), $controller, [System.Text.UTF8Encoding]::new($false))
[System.IO.File]::WriteAllText((Join-Path $backendRoot 'src/routes/v1/chat.routes.js'), $routes, [System.Text.UTF8Encoding]::new($false))
[System.IO.File]::WriteAllText((Join-Path $backendRoot 'src/validators/chat.validator.js'), $validator, [System.Text.UTF8Encoding]::new($false))
[System.IO.File]::WriteAllText($routesIndexPath, $routesIndex, [System.Text.UTF8Encoding]::new($false))
