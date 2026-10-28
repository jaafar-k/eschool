import { ForbiddenException } from '@nestjs/common';
import { Role } from '../prisma/enums.js';
import { ClassesService } from './classes.service.js';
import { AuthUser } from '../common/decorators.js';

/** Minimal chainable orm model mock. */
function ormModel(terminals: Record<string, unknown> = {}) {
  const chain: Record<string, unknown> = { ...terminals };
  const self = new Proxy(chain, {
    get(target, prop: string) {
      if (prop in target) return target[prop];
      return vi.fn().mockReturnValue(self);
    },
  });
  return self;
}

describe('ClassesService myChildren', () => {
  it('rejects non-parent roles', async () => {
    const service = new ClassesService({} as never, { log: vi.fn() } as never);
    const student: AuthUser = {
      id: 's1',
      email: 's@example.com',
      role: Role.STUDENT,
      schoolId: 'school-a',
      firstName: 'S',
      lastName: 'T',
    };
    await expect(service.myChildren(student)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('returns only linked children for parents', async () => {
    const all = vi.fn().mockResolvedValue([
      {
        child: {
          id: 'child-1',
          email: 'c@example.com',
          role: Role.STUDENT,
          firstName: 'Kid',
          lastName: 'One',
          schoolId: 'school-a',
          deletedAt: null,
        },
      },
    ]);
    const select = vi.fn().mockReturnValue({ all });
    const include = vi.fn().mockImplementation((_rel, builder) => {
      builder({ select });
      return { all };
    });
    const where = vi.fn().mockReturnValue({ include });
    const prisma = {
      orm: {
        ParentLink: { where },
      },
    };
    const service = new ClassesService(prisma as never, { log: vi.fn() } as never);
    const parent: AuthUser = {
      id: 'parent-1',
      email: 'p@example.com',
      role: Role.PARENT,
      schoolId: 'school-a',
      firstName: 'P',
      lastName: 'A',
    };

    const children = await service.myChildren(parent);

    expect(where).toHaveBeenCalledWith({ parentId: 'parent-1' });
    expect(include).toHaveBeenCalledWith('child', expect.any(Function));
    expect(select).toHaveBeenCalled();
    expect(children).toHaveLength(1);
    expect(children[0]).toMatchObject({ id: 'child-1', email: 'c@example.com' });
    expect(children[0]).not.toHaveProperty('passwordHash');
  });
});
