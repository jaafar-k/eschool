import {
  CanActivate,
  ExecutionContext,
  Injectable,
  mixin,
  Type,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '../prisma/enums.js';
import { ROLES_KEY } from './decorators.js';
import { isAdminRole } from './roles.js';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required?.length) return true;
    const { user } = context.switchToHttp().getRequest();
    if (!user) return false;
    if (required.includes(user.role)) return true;
    // Organization admins inherit any endpoint that allows ADMIN
    if (isAdminRole(user.role) && required.includes(Role.ADMIN)) return true;
    return false;
  }
}

/** Optional helper if you prefer explicit role lists without Reflector metadata */
export function RolesGuardOf(...roles: Role[]): Type<CanActivate> {
  @Injectable()
  class MixinRolesGuard implements CanActivate {
    canActivate(context: ExecutionContext): boolean {
      const { user } = context.switchToHttp().getRequest();
      return !!user && roles.includes(user.role);
    }
  }
  return mixin(MixinRolesGuard);
}
