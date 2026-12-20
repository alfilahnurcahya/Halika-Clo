import { successResponse } from '../utils/api-response.js';
import * as adminUserService from '../services/admin-user.service.js';

function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res)).catch(next);
  };
}

export const listAdminUsers = asyncHandler(async (req, res) => {
  const data = await adminUserService.listAdminUsers();
  res.status(200).json(successResponse('Admin users retrieved successfully.', data));
});

export const createAdminUser = asyncHandler(async (req, res) => {
  const data = await adminUserService.createAdminUser(req.validatedAdminUserCreate);
  res.status(201).json(successResponse('Admin user created successfully.', data));
});

export const updateAdminUser = asyncHandler(async (req, res) => {
  const data = await adminUserService.updateAdminUser({
    userId: req.params.id,
    actorAdminId: req.adminUser.id,
    input: req.validatedAdminUserUpdate,
  });
  res.status(200).json(successResponse('Admin user updated successfully.', data));
});
