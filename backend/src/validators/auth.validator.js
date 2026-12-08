import { AppError } from '../utils/app-error.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BCRYPT_MAX_BYTES = 72;

export function validateLogin(req, res, next) {
  try {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new AppError('Request body must be a JSON object.', 400);
    }

    if (typeof body.email !== 'string') {
      throw new AppError('Email is required and must be a string.', 400);
    }
    const email = body.email.trim().toLowerCase();
    if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
      throw new AppError('A valid email address is required.', 400);
    }

    if (typeof body.password !== 'string' || body.password.length === 0) {
      throw new AppError('Password is required.', 400);
    }
    if (Buffer.byteLength(body.password, 'utf8') > BCRYPT_MAX_BYTES) {
      throw new AppError('Password exceeds the supported length.', 400);
    }

    // Keep the password unchanged; leading/trailing spaces may be intentional.
    req.validatedCredentials = { email, password: body.password };
    return next();
  } catch (error) {
    return next(error);
  }
}
