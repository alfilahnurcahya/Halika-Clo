import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import bcrypt from 'bcryptjs';
import { disconnectDatabase, getPrismaClient } from '../src/config/database.js';
import * as adminRepository from '../src/repositories/admin.repository.js';

const BCRYPT_ROUNDS = 12;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

class AdminSetupError extends Error {}

function promptHidden(prompt) {
  if (!stdin.isTTY || typeof stdin.setRawMode !== 'function') {
    return Promise.reject(new AdminSetupError('Password input requires an interactive terminal.'));
  }

  return new Promise((resolve, reject) => {
    let value = '';
    const wasRaw = stdin.isRaw;
    stdout.write(prompt);
    stdin.setRawMode(true);
    stdin.resume();

    const finish = (error) => {
      stdin.removeListener('data', onData);
      stdin.setRawMode(wasRaw ?? false);
      stdin.pause();
      stdout.write('\n');
      if (error) reject(error);
      else resolve(value);
    };

    const onData = (chunk) => {
      for (const character of chunk.toString('utf8')) {
        if (character === '\u0003') return finish(new AdminSetupError('Admin creation cancelled.'));
        if (character === '\r' || character === '\n') return finish();
        if (character === '\u007f' || character === '\b') {
          value = [...value].slice(0, -1).join('');
          continue;
        }
        if (character >= ' ' && character !== '\u007f') value += character;
      }
    };

    stdin.on('data', onData);
  });
}

async function createFirstAdmin() {
  const terminal = createInterface({ input: stdin, output: stdout });
  let email;
  let displayName;
  try {
    email = (await terminal.question('Admin email: ')).trim().toLowerCase();
    displayName = (await terminal.question('Admin display name: ')).trim();
  } finally {
    terminal.close();
  }

  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    throw new AdminSetupError('A valid admin email is required.');
  }
  if (!displayName || displayName.length > 120) {
    throw new AdminSetupError('Display name must contain 1 to 120 characters.');
  }

  const existing = await adminRepository.findAdminIdByEmail(email);
  if (existing) {
    stdout.write('An admin with this email already exists; no changes were made.\n');
    return;
  }

  const adminCount = await adminRepository.countAdmins();
  if (adminCount > 0) {
    stdout.write('An admin account already exists; first-admin bootstrap is disabled. No changes were made.\n');
    return;
  }

  const password = await promptHidden('Password (12-72 UTF-8 bytes): ');
  const confirmation = await promptHidden('Confirm password: ');
  if (password !== confirmation) throw new AdminSetupError('Passwords do not match.');

  const passwordBytes = Buffer.byteLength(password, 'utf8');
  if (passwordBytes < 12 || passwordBytes > 72) {
    throw new AdminSetupError('Password must contain 12 to 72 UTF-8 bytes.');
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const result = await adminRepository.createInitialOwner({ email, displayName, passwordHash });
  if (result.error === 'admins-exist') {
    stdout.write('An admin account was created concurrently; first-owner bootstrap was cancelled. No changes were made.\n');
    return;
  }
  stdout.write('Initial Owner account created successfully. The password was not displayed or stored in plaintext.\n');
}

try {
  // This is an explicit one-off command; server startup never creates an admin.
  await getPrismaClient().$connect();
  await createFirstAdmin();
} catch (error) {
  if (error?.code === 'P2002') {
    console.error('An admin with this email already exists; no changes were made.');
  } else if (error instanceof AdminSetupError) {
    console.error(error.message);
  } else {
    // Avoid printing Prisma/driver errors because they may contain connection details.
    console.error('Admin creation failed. Check database configuration and retry; sensitive details were omitted.');
  }
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
