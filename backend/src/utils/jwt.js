import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

const TOKEN_ISSUER = 'halika-clo-api';
const TOKEN_AUDIENCE = 'halika-clo-admin';
const TOKEN_LIFETIME = '1h';

export function createAdminToken(adminId) {
  return jwt.sign({}, env.jwtSecret, {
    algorithm: 'HS256',
    subject: adminId,
    issuer: TOKEN_ISSUER,
    audience: TOKEN_AUDIENCE,
    expiresIn: TOKEN_LIFETIME,
  });
}

export function verifyAdminToken(token) {
  return jwt.verify(token, env.jwtSecret, {
    algorithms: ['HS256'],
    issuer: TOKEN_ISSUER,
    audience: TOKEN_AUDIENCE,
  });
}
