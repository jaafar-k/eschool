import { ForbiddenException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { ClassesService } from './classes.service';
import { AuthUser } from '../common/decorators';

describe('ClassesService myChildren', () => {
  it('rejects non-parent roles', async () => {
    const service = new ClassesService({} as never, { log: jest.fn() } as never);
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
    const prisma = {
      parentLink: {
        findMany: jest.fn().mockResolvedValue([
          {
            child: {
              id: 'child-1',
              email: 'c@example.com',
              role: Role.STUDENT,
              passwordHash: 'secret',
              firstName: 'Kid',
              lastName: 'One',
              schoolId: 'school-a',
            },
          },
        ]),
      },
    };
    const service = new ClassesService(prisma as never, { log: jest.fn() } as never);
    const parent: AuthUser = {
      id: 'parent-1',
      email: 'p@example.com',
      role: Role.PARENT,
      schoolId: 'school-a',
      firstName: 'P',
      lastName: 'A',
    };

    const children = await service.myChildren(parent);

    expect(prisma.parentLink.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ parentId: 'parent-1' }),
      }),
    );
    expect(children).toHaveLength(1);
    expect(children[0]).toMatchObject({ id: 'child-1', email: 'c@example.com' });
    expect(children[0]).not.toHaveProperty('passwordHash');
  });
});
