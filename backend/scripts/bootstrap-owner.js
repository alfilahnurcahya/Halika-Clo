import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { disconnectDatabase, getPrismaClient } from '../src/config/database.js';
import { promoteFirstOwnerByEmail } from '../src/repositories/admin.repository.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
class OwnerBootstrapError extends Error {}

async function bootstrapOwner() {
  if (!stdin.isTTY) throw new OwnerBootstrapError('Owner bootstrap requires an interactive authorized terminal.');

  const terminal = createInterface({ input: stdin, output: stdout });
  let email;
  let confirmation;
  try {
    email = (await terminal.question('Existing active admin email to promote to Owner: ')).trim().toLowerCase();
    confirmation = (await terminal.question('Re-enter the exact email to confirm: ')).trim().toLowerCase();
  } finally {
    terminal.close();
  }

  if (!EMAIL_PATTERN.test(email) || email !== confirmation) {
    throw new OwnerBootstrapError('The target email is invalid or confirmation did not match.');
  }

  const result = await promoteFirstOwnerByEmail(email);
  if (result.error === 'owner-exists') throw new OwnerBootstrapError('An Owner already exists; bootstrap was refused.');
  if (result.error === 'admin-not-found') throw new OwnerBootstrapError('No account matches the explicitly provided email.');
  if (result.error === 'email-ambiguous') throw new OwnerBootstrapError('More than one account matches that email; no changes were made.');
  if (result.error === 'admin-inactive') throw new OwnerBootstrapError('The selected account is inactive; no changes were made.');

  stdout.write(`Owner role assigned to ${result.admin.email}.\n`);
}

try {
  await getPrismaClient().$connect();
  await bootstrapOwner();
} catch (error) {
  if (error instanceof OwnerBootstrapError) console.error(error.message);
  else console.error('Owner bootstrap failed. Check database configuration; sensitive details were omitted.');
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
