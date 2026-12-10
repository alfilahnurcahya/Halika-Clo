import { successResponse } from '../utils/api-response.js';
import * as stockService from '../services/stock.service.js';

function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res)).catch(next);
  };
}

export const updateAdminProductStock = asyncHandler(async (req, res) => {
  const data = await stockService.updateVariantStock({
    ...req.validatedStockUpdate,
    adminUserId: req.adminUser.id,
  });

  res.status(200).json(successResponse('Stock updated successfully.', data));
});
