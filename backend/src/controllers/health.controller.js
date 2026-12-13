import { successResponse } from '../utils/api-response.js';
import { getDatabaseStatus } from '../config/database.js';

export async function getHealth(req, res) {
  res.status(200).json(successResponse('Service is alive.', {
    status: 'ok',
    timestamp: new Date().toISOString(),
  }));
}

export async function getReadiness(req, res) {
  const database = await getDatabaseStatus();
  const ready = database.status === 'connected';
  const data = {
    status: ready ? 'ready' : 'not_ready',
    database,
    timestamp: new Date().toISOString(),
  };

  if (!ready) {
    return res.status(503).json({
      success: false,
      message: 'Service is not ready.',
      data,
    });
  }

  return res.status(200).json(successResponse('Service is ready.', data));
}
