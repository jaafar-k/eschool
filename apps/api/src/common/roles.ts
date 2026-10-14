import { Role } from '../prisma/enums.js';

/** Branch admin or organization admin - both may manage the active school. */
export function isAdminRole(role: Role): boolean {
  return role === Role.ADMIN || role === Role.ORG_ADMIN;
}

/** Roles allowed into the admin web app. */
export function isAdminPortalRole(role: Role | string): boolean {
  return role === Role.ADMIN || role === Role.ORG_ADMIN || role === 'ADMIN' || role === 'ORG_ADMIN';
}
