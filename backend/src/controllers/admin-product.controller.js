import { successResponse } from '../utils/api-response.js';
import * as adminProductService from '../services/admin-product.service.js';

function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res)).catch(next);
  };
}

export const createAdminProduct = asyncHandler(async (req, res) => {
  const data = await adminProductService.createAdminProduct(req.validatedProductCreate);
  res.status(201).json(successResponse('Product created successfully.', data));
});

export const listAdminProducts = asyncHandler(async (req, res) => {
  const data = await adminProductService.listAdminProducts(req.validatedAdminProductQuery);
  res.status(200).json(successResponse('Admin products retrieved successfully.', data));
});

export const updateAdminProduct = asyncHandler(async (req, res) => {
  const data = await adminProductService.updateAdminProduct({
    productId: req.params.id,
    input: req.validatedProductUpdate,
    adminUserId: req.adminUser.id,
  });

  res.status(200).json(successResponse('Product updated successfully.', data));
});

export const deleteAdminProduct = asyncHandler(async (req, res) => {
  const data = await adminProductService.deleteAdminProduct(req.params.id);
  res.status(200).json(successResponse('Product deleted successfully.', data));
});

export const archiveAdminProduct = asyncHandler(async (req, res) => {
  const data = await adminProductService.archiveAdminProduct(req.params.id);
  res.status(200).json(successResponse('Product archived successfully.', data));
});
