import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '../prisma/enums.js';
import { RolesGuard } from './roles.guard.js';

describe('RolesGuard', () => {
  function ctx(user: { role: Role } | null): ExecutionContext {
    return {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    } as unknown as ExecutionContext;
  }

  function guardWith(required: Role[] | undefined) {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue(required),
    } as unknown as Reflector;
    return new RolesGuard(reflector);
  }

  it('allows any authenticated role when no @Roles metadata', () => {
    const guard = guardWith(undefined);
    expect(guard.canActivate(ctx({ role: Role.STUDENT }))).toBe(true);
  });

  it('denies when user is missing', () => {
    const guard = guardWith([Role.ADMIN]);
    expect(guard.canActivate(ctx(null))).toBe(false);
  });

  it('allows an exact matching role', () => {
    const guard = guardWith([Role.TEACHER, Role.ADMIN]);
    expect(guard.canActivate(ctx({ role: Role.TEACHER }))).toBe(true);
  });

  it('lets ORG_ADMIN inherit ADMIN-tagged endpoints', () => {
    const guard = guardWith([Role.ADMIN]);
    expect(guard.canActivate(ctx({ role: Role.ORG_ADMIN }))).toBe(true);
  });

  it('does not let ORG_ADMIN inherit non-ADMIN role lists', () => {
    const guard = guardWith([Role.PARENT]);
    expect(guard.canActivate(ctx({ role: Role.ORG_ADMIN }))).toBe(false);
  });

  it('denies STUDENT on ADMIN/TEACHER endpoints', () => {
    const guard = guardWith([Role.ADMIN, Role.TEACHER]);
    expect(guard.canActivate(ctx({ role: Role.STUDENT }))).toBe(false);
    expect(guard.canActivate(ctx({ role: Role.PARENT }))).toBe(false);
  });
});
