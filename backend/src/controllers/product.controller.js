import { successResponse } from '../utils/api-response.js';
import * as productService from '../services/product.service.js';

function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res)).catch(next);
  };
}

export const listProducts = asyncHandler(async (req, res) => {
  const data = await productService.listProducts(req.validatedProductQuery);
  res.status(200).json(successResponse('Products retrieved successfully.', data));
});

export const getProductFilters = asyncHandler(async (req, res) => {
  const data = await productService.getProductFilters();
  res.status(200).json(successResponse('Product filters retrieved successfully.', data));
});

export const getProductBySlug = asyncHandler(async (req, res) => {
  const data = await productService.getProductBySlug(req.params.slug);
  res.status(200).json(successResponse('Product retrieved successfully.', data));
});
