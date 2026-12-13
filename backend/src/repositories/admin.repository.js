import { getPrismaClient } from '../config/database.js';

const ADMIN_PROFILE_SELECT = {
  id: true,
  email: true,
  displayName: true,
  role: true,
  isActive: true,
  createdAt: true,
};

export function findAdminByEmail(email) {
  return getPrismaClient().adminUser.findUnique({
    where: { email },
    select: { ...ADMIN_PROFILE_SELECT, passwordHash: true },
  });
}

export function findAdminProfileById(id) {
  return getPrismaClient().adminUser.findUnique({
    where: { id },
    select: ADMIN_PROFILE_SELECT,
  });
}

export function findAdminIdByEmail(email) {
  return getPrismaClient().adminUser.findFirst({
    where: { email: { equals: email, mode: 'insensitive' } },
    select: { id: true },
  });
}

export function countAdmins() {
  return getPrismaClient().adminUser.count();
}

export function createInitialOwner({ email, displayName, passwordHash }) {
  const prisma = getPrismaClient();

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`WITH owner_lock AS MATERIALIZED (SELECT pg_advisory_xact_lock(716114726199::bigint)) SELECT 1::int AS locked FROM owner_lock`;
    const adminCount = await tx.adminUser.count();
    if (adminCount > 0) return { error: 'admins-exist' };

    const admin = await tx.adminUser.create({
      data: { email, displayName, passwordHash, role: 'OWNER' },
      select: ADMIN_PROFILE_SELECT,
    });
    return { admin };
  });
}

export function promoteFirstOwnerByEmail(email) {
  const prisma = getPrismaClient();

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`WITH owner_lock AS MATERIALIZED (SELECT pg_advisory_xact_lock(716114726199::bigint)) SELECT 1::int AS locked FROM owner_lock`;
    const ownerCount = await tx.adminUser.count({ where: { role: 'OWNER' } });
    if (ownerCount > 0) return { error: 'owner-exists' };

    const matches = await tx.adminUser.findMany({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { id: true, isActive: true },
      take: 2,
    });
    if (matches.length === 0) return { error: 'admin-not-found' };
    if (matches.length > 1) return { error: 'email-ambiguous' };
    if (!matches[0].isActive) return { error: 'admin-inactive' };

    const admin = await tx.adminUser.update({
      where: { id: matches[0].id },
      data: { role: 'OWNER' },
      select: ADMIN_PROFILE_SELECT,
    });
    return { admin };
  });
}
