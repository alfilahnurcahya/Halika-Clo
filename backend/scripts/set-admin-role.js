import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { disconnectDatabase, getPrismaClient } from '../src/config/database.js';
import { setAdminUserRoleByEmail } from '../src/repositories/admin-user.repository.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
class RoleChangeError extends Error {}

async function setRole() {
  if (!stdin.isTTY) throw new RoleChangeError('Role changes require an interactive authorized terminal.');

  const terminal = createInterface({ input: stdin, output: stdout });
  let email;
  let role;
  let confirmation;
  try {
    email = (await terminal.question('Target admin email: ')).trim().toLowerCase();
    role = (await terminal.question('Role (OWNER or ADMIN): ')).trim().toUpperCase();
    confirmation = (await terminal.question(`Type SET ${role} ${email} to confirm: `)).trim();
  } finally {
    terminal.close();
  }

  if (!EMAIL_PATTERN.test(email) || !['OWNER', 'ADMIN'].includes(role)) {
    throw new RoleChangeError('A valid email and role are required.');
  }
  if (confirmation !== `SET ${role} ${email}`) {
    throw new RoleChangeError('Confirmation did not match; no changes were made.');
  }

  const result = await setAdminUserRoleByEmail({ email, role });
  if (result.error === 'user-not-found') throw new RoleChangeError('No account matches the explicitly provided email.');
  if (result.error === 'email-ambiguous') throw new RoleChangeError('More than one account matches that email; no changes were made.');
  if (result.error === 'user-inactive') throw new RoleChangeError('An inactive account cannot be promoted to Owner.');
  if (result.error === 'role-unchanged') throw new RoleChangeError('The account already has that role.');
  if (result.error === 'last-active-owner') throw new RoleChangeError('The last active Owner cannot be demoted.');

  stdout.write(`Role ${result.user.role} assigned to ${result.user.email}.\n`);
}

try {
  await getPrismaClient().$connect();
  await setRole();
} catch (error) {
  if (error instanceof RoleChangeError) console.error(error.message);
  else console.error('Role change failed. Check database configuration; sensitive details were omitted.');
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
