import { getPrismaClient } from '../config/database.js';

const ADMIN_PROFILE_SELECT = {
  id: true,
  email: true,
  displayName: true,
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
  return getPrismaClient().adminUser.findUnique({
    where: { email },
    select: { id: true },
  });
}

export function countAdmins() {
  return getPrismaClient().adminUser.count();
}

export function createAdmin({ email, displayName, passwordHash }) {
  return getPrismaClient().adminUser.create({
    data: { email, displayName, passwordHash },
    select: ADMIN_PROFILE_SELECT,
  });
}
