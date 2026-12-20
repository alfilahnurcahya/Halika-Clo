import bcrypt from 'bcryptjs';
import * as adminUserRepository from '../repositories/admin-user.repository.js';
import { AppError } from '../utils/app-error.js';

const BCRYPT_ROUNDS = 12;

export function listAdminUsers() {
  return adminUserRepository.listAdminUsers();
}

export async function createAdminUser({ email, displayName, password }) {
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  try {
    const result = await adminUserRepository.createAdminUser({ email, displayName, passwordHash });
    if (result.error === 'email-conflict') throw new AppError('An account with this email already exists.', 409);
    return result.user;
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error?.code === 'P2002') throw new AppError('An account with this email already exists.', 409);
    throw error;
  }
}

export async function updateAdminUser({ userId, actorAdminId, input }) {
  const result = await adminUserRepository.updateAdminUser({ userId, actorAdminId, input });
  if (result.error === 'user-not-found') throw new AppError('Admin user not found.', 404);
  if (result.error === 'self-deactivation') throw new AppError('You cannot deactivate your own Owner account.', 409);
  if (result.error === 'last-active-owner') throw new AppError('The last active Owner cannot be deactivated.', 409);
  return result.user;
}
