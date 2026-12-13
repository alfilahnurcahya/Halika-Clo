import { getPrismaClient } from '../config/database.js';

const USER_SELECT = {
  id: true,
  email: true,
  displayName: true,
  role: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
};

async function lockOwnerGuard(tx) {
  // Shared with the privileged bootstrap scripts so owner-count changes serialize.
  await tx.$queryRaw`WITH owner_lock AS MATERIALIZED (SELECT pg_advisory_xact_lock(716114726199::bigint)) SELECT 1::int AS locked FROM owner_lock`;
}

export function listAdminUsers() {
  return getPrismaClient().adminUser.findMany({
    select: USER_SELECT,
    orderBy: [{ displayName: 'asc' }, { email: 'asc' }],
  });
}

export async function createAdminUser({ email, displayName, passwordHash }) {
  const prisma = getPrismaClient();
  const matches = await prisma.adminUser.findMany({
    where: { email: { equals: email, mode: 'insensitive' } },
    select: { id: true },
    take: 1,
  });
  if (matches.length > 0) return { error: 'email-conflict' };

  const user = await prisma.adminUser.create({
    data: { email, displayName, passwordHash, role: 'ADMIN' },
    select: USER_SELECT,
  });
  return { user };
}

export function updateAdminUser({ userId, actorAdminId, input }) {
  const prisma = getPrismaClient();

  return prisma.$transaction(async (tx) => {
    await lockOwnerGuard(tx);
    const existing = await tx.adminUser.findUnique({
      where: { id: userId },
      select: { id: true, role: true, isActive: true },
    });
    if (!existing) return { error: 'user-not-found' };

    if (userId === actorAdminId && existing.role === 'OWNER' && input.isActive === false) {
      return { error: 'self-deactivation' };
    }

    if (existing.role === 'OWNER' && existing.isActive && input.isActive === false) {
      const activeOwnerCount = await tx.adminUser.count({
        where: { role: 'OWNER', isActive: true },
      });
      if (activeOwnerCount <= 1) return { error: 'last-active-owner' };
    }

    const user = await tx.adminUser.update({
      where: { id: userId },
      data: input,
      select: USER_SELECT,
    });
    return { user };
  });
}

export function setAdminUserRoleByEmail({ email, role }) {
  const prisma = getPrismaClient();

  return prisma.$transaction(async (tx) => {
    await lockOwnerGuard(tx);
    const matches = await tx.adminUser.findMany({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { id: true, role: true, isActive: true },
      take: 2,
    });
    if (matches.length === 0) return { error: 'user-not-found' };
    if (matches.length > 1) return { error: 'email-ambiguous' };

    const existing = matches[0];
    if (!existing.isActive && role === 'OWNER') return { error: 'user-inactive' };
    if (existing.role === role) return { error: 'role-unchanged' };

    if (existing.role === 'OWNER' && existing.isActive && role !== 'OWNER') {
      const activeOwnerCount = await tx.adminUser.count({
        where: { role: 'OWNER', isActive: true },
      });
      if (activeOwnerCount <= 1) return { error: 'last-active-owner' };
    }

    const user = await tx.adminUser.update({
      where: { id: existing.id },
      data: { role },
      select: USER_SELECT,
    });
    return { user };
  });
}
