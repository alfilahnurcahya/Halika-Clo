import { successResponse } from '../utils/api-response.js';
import * as authService from '../services/auth.service.js';

function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res)).catch(next);
  };
}

export const login = asyncHandler(async (req, res) => {
  const data = await authService.login(req.validatedCredentials);
  res.status(200).json(successResponse('Admin logged in successfully.', data));
});

export const me = asyncHandler(async (req, res) => {
  const user = authService.toAdminProfile(req.adminUser);
  // The frontend authApi.me wrapper expects the profile itself in data.
  res.status(200).json(successResponse('Admin profile retrieved successfully.', user));
});
