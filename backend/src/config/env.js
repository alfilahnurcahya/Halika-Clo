import 'dotenv/config';

// Centralize environment parsing so invalid settings fail early at startup.
const port = Number(process.env.PORT ?? 5000);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535.');
}

// Read allowed frontend origins from environment variables.
const corsOrigins = (process.env.CORS_ORIGINS ?? 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const PLACEHOLDER_SECRET_PATTERN = /(?:replace[_ -]?with|change[_ -]?me|your[_ -]?(?:jwt[_ -]?)?secret|placeholder|example[_ -]?secret)/i;
const PREDICTABLE_SEQUENCES = [
  'abcdefghijklmnopqrstuvwxyz',
  'zyxwvutsrqponmlkjihgfedcba',
  '0123456789',
  '9876543210',
  'qwertyuiop',
  'poiuytrewq',
  'asdfghjkl',
  'lkjhgfdsa',
  'zxcvbnm',
  'mnbvcxz',
];

function hasObviousWeakPattern(secret) {
  const normalized = secret.toLowerCase();

  if (PREDICTABLE_SEQUENCES.some((sequence) => normalized.includes(sequence))) return true;
  if (/(.)\1{5,}/u.test(normalized)) return true;

  // Reject an exact repetition of any shorter period covering the whole secret.
  for (let periodLength = 1; periodLength <= Math.floor(normalized.length / 2); periodLength += 1) {
    if (normalized.length % periodLength !== 0) continue;

    let repeatsPeriod = true;
    for (let index = periodLength; index < normalized.length; index += 1) {
      if (normalized[index] !== normalized[index % periodLength]) {
        repeatsPeriod = false;
        break;
      }
    }
    if (repeatsPeriod) return true;
  }

  // Reject long monotonically increasing or decreasing character runs.
  let increasing = 1;
  let decreasing = 1;
  for (let index = 1; index < normalized.length; index += 1) {
    const difference = normalized.charCodeAt(index) - normalized.charCodeAt(index - 1);
    increasing = difference === 1 ? increasing + 1 : 1;
    decreasing = difference === -1 ? decreasing + 1 : 1;
    if (increasing >= 8 || decreasing >= 8) return true;
  }

  return false;
}

export function validateJwtSecret(secret, nodeEnv = 'development') {
  if (typeof secret !== 'string' || Buffer.byteLength(secret, 'utf8') < 32) {
    throw new Error('JWT_SECRET must be configured and contain at least 32 bytes.');
  }

  if (nodeEnv === 'production') {
    if (PLACEHOLDER_SECRET_PATTERN.test(secret)) {
      throw new Error('JWT_SECRET must not contain a known placeholder in production.');
    }

    if (hasObviousWeakPattern(secret)) {
      throw new Error('JWT_SECRET contains an obvious weak or predictable pattern in production.');
    }
  }

  return secret;
}

// Validate configuration without ever including the secret in an error message.
const nodeEnv = process.env.NODE_ENV ?? 'development';
const jwtSecret = validateJwtSecret(process.env.JWT_SECRET, nodeEnv);

export const env = {
  nodeEnv,
  port,
  databaseUrl: process.env.DATABASE_URL,
  corsOrigins,
  jwtSecret,
  aiServiceUrl: process.env.AI_SERVICE_URL?.trim() || undefined,
  aiServiceKey: process.env.AI_SERVICE_KEY?.trim() || undefined,
};
