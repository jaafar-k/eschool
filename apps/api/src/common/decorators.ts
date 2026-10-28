import {
  SetMetadata,
  createParamDecorator,
  ExecutionContext,
} from '@nestjs/common';
import { Role } from '../prisma/enums.js';

export const ROLES_KEY = 'roles';
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

export class AuthUser {
  id!: string;
  email!: string;
  role!: Role;
  schoolId!: string;
  firstName!: string;
  lastName!: string;
}

/** User columns safe to load/return — never includes passwordHash. */
export const userSafeFields = [
  'id',
  'email',
  'phone',
  'firstName',
  'lastName',
  'role',
  'schoolId',
  'createdAt',
  'deletedAt',
] as const;

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser => {
    const request = ctx.switchToHttp().getRequest();
    return request.user;
  },
);

export function sanitizeUser<T extends { passwordHash?: string }>(user: T) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { passwordHash, ...rest } = user;
  return rest;
}
