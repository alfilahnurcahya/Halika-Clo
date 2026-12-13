import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import * as adminRepository from '../repositories/admin.repository.js';
import { AppError } from '../utils/app-error.js';
import { createAdminToken } from '../utils/jwt.js';

const BCRYPT_ROUNDS = 12;
// Top-level await completes this one-time hash before the server can accept requests.
const DUMMY_PASSWORD_HASH = await bcrypt.hash(
  randomBytes(32).toString('base64url'),
  BCRYPT_ROUNDS,
);

export function toAdminProfile(admin) {
  return {
    id: admin.id,
    email: admin.email,
    name: admin.displayName,
    displayName: admin.displayName,
    role: admin.role,
    isActive: admin.isActive,
    createdAt: admin.createdAt,
  };
}

export async function login({ email, password }) {
  const admin = await adminRepository.findAdminByEmail(email);
  const passwordHash = admin?.passwordHash ?? DUMMY_PASSWORD_HASH;
  const passwordMatches = await bcrypt.compare(password, passwordHash);

  // Use the same response for unknown emails, wrong passwords, and disabled accounts.
  if (!admin || !admin.isActive || !passwordMatches) {
    throw new AppError('Email atau password tidak valid.', 401);
  }

  return {
    token: createAdminToken(admin.id),
    user: toAdminProfile(admin),
  };
}

