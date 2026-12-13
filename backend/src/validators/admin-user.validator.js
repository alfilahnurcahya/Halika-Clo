import { AppError } from '../utils/app-error.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CREATE_FIELDS = new Set(['email', 'displayName', 'password', 'role']);
const UPDATE_FIELDS = new Set(['displayName', 'isActive']);

function addError(errors, field, message) {
  errors.push({ field, message });
}

function validateObject(body, errors) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    addError(errors, 'body', 'Body harus berupa object JSON.');
    return false;
  }
  return true;
}

export function validateAdminUserId(req, res, next) {
  if (!UUID_PATTERN.test(req.params.id)) return next(new AppError('Invalid user ID.', 400));
  return next();
}

export function validateAdminUserCreate(req, res, next) {
  try {
    const errors = [];
    const body = req.body;
    if (!validateObject(body, errors)) throw new AppError('Validation failed.', 400, errors);

    for (const field of Object.keys(body)) {
      if (!CREATE_FIELDS.has(field)) addError(errors, field, 'Field tidak dikenal.');
    }

    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!EMAIL_PATTERN.test(email) || email.length > 254) addError(errors, 'email', 'Email harus valid dan maksimal 254 karakter.');

    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    if (displayName.length < 1 || displayName.length > 120) addError(errors, 'displayName', 'Nama harus berisi 1 sampai 120 karakter.');

    if (typeof body.password !== 'string') {
      addError(errors, 'password', 'Password harus berupa teks.');
    } else {
      const passwordBytes = Buffer.byteLength(body.password, 'utf8');
      if (passwordBytes < 12 || passwordBytes > 72) addError(errors, 'password', 'Password harus berukuran 12 sampai 72 byte UTF-8.');
    }

    if (body.role !== undefined && body.role !== 'ADMIN') {
      addError(errors, 'role', 'Endpoint ini hanya dapat membuat akun dengan role ADMIN.');
    }

    if (errors.length > 0) throw new AppError('Validation failed.', 400, errors);
    req.validatedAdminUserCreate = { email, displayName, password: body.password };
    return next();
  } catch (error) {
    return next(error);
  }
}

export function validateAdminUserUpdate(req, res, next) {
  try {
    const errors = [];
    const body = req.body;
    if (!validateObject(body, errors)) throw new AppError('Validation failed.', 400, errors);

    for (const field of Object.keys(body)) {
      if (field === 'role') addError(errors, field, 'Role hanya dapat diubah melalui perintah administratif yang berwenang.');
      else if (!UPDATE_FIELDS.has(field)) addError(errors, field, 'Field tidak dikenal.');
    }

    if (Object.keys(body).length === 0) addError(errors, 'body', 'Berikan minimal satu field untuk diperbarui.');

    const input = {};
    if (body.displayName !== undefined) {
      if (typeof body.displayName !== 'string' || body.displayName.trim().length < 1 || body.displayName.trim().length > 120) {
        addError(errors, 'displayName', 'Nama harus berisi 1 sampai 120 karakter.');
      } else {
        input.displayName = body.displayName.trim();
      }
    }

    if (body.isActive !== undefined) {
      if (typeof body.isActive !== 'boolean') addError(errors, 'isActive', 'Status aktif harus berupa boolean.');
      else input.isActive = body.isActive;
    }

    if (errors.length > 0) throw new AppError('Validation failed.', 400, errors);
    req.validatedAdminUserUpdate = input;
    return next();
  } catch (error) {
    return next(error);
  }
}
