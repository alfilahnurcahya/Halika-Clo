import * as adminRepository from '../repositories/admin.repository.js';
import { AppError } from '../utils/app-error.js';
import { verifyAdminToken } from '../utils/jwt.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function requireAdmin(req, res, next) {
  const authorization = req.get('authorization');
  const match = typeof authorization === 'string'
    ? authorization.match(/^Bearer\s+([^\s]+)$/i)
    : null;

  if (!match) return next(new AppError('Authentication is required.', 401));

  let claims;
  try {
    claims = verifyAdminToken(match[1]);
  } catch {
    return next(new AppError('Authentication token is invalid or expired.', 401));
  }

  if (!claims || typeof claims.sub !== 'string' || !UUID_PATTERN.test(claims.sub)) {
    return next(new AppError('Authentication token is invalid or expired.', 401));
  }

  try {
    const admin = await adminRepository.findAdminProfileById(claims.sub);
    if (!admin) return next(new AppError('Authentication is required.', 401));
    if (!admin.isActive) return next(new AppError('Admin account is inactive.', 403));

    // Attach only the public profile; passwordHash is never selected here.
    req.adminUser = admin;
    return next();
  } catch (error) {
    return next(error);
  }
}

export function requireOwner(req, res, next) {
  if (req.adminUser?.role !== 'OWNER') {
    return next(new AppError('Owner access is required.', 403));
  }
  return next();
}
