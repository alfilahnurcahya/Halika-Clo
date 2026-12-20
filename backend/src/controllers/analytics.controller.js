import { successResponse } from '../utils/api-response.js';
import * as analyticsService from '../services/analytics.service.js';

function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res)).catch(next);
  };
}

export const getAnalyticsSummary = asyncHandler(async (req, res) => {
  const data = await analyticsService.getAnalyticsSummary(req.validatedAnalyticsQuery);

  res.status(200).json(successResponse('Analytics summary retrieved successfully.', data));
});
