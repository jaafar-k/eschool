vi.mock('../prisma/query-helpers.js', () => ({
  classIdsForSchool: vi.fn(async () => [
    'class-1',
    'class-allowed',
    'class-mine',
    'class-x',
  ]),
  classIdsOwnedByTeacher: vi.fn(async () => ['class-1', 'class-allowed']),
}));

import { ForbiddenException } from '@nestjs/common';
import { Role } from '../prisma/enums.js';
import { AnnouncementsService } from './announcements.service.js';
import { AuthUser } from '../common/decorators.js';

/** Chainable mock for Prisma 8 `orm.Model` collections. */
function mockModel(terminal: {
  first?: unknown;
  all?: unknown;
  create?: unknown;
  update?: unknown;
  updateAndCount?: number;
}) {
  const api: Record<string, unknown> = {};
  const self = () => api;
  for (const m of [
    'where',
    'include',
    'orderBy',
    'select',
    'limit',
    'offset',
  ]) {
    api[m] = vi.fn(self);
  }
  api.first = vi.fn().mockResolvedValue(terminal.first ?? null);
  api.all = vi.fn().mockResolvedValue(terminal.all ?? []);
  api.aggregate = vi.fn().mockResolvedValue({ n: 0 });
  api.create = vi.fn().mockResolvedValue(terminal.create ?? {});
  api.update = vi.fn().mockResolvedValue(terminal.update ?? {});
  api.updateAndCount = vi
    .fn()
    .mockResolvedValue(terminal.updateAndCount ?? 0);
  api.delete = vi.fn().mockResolvedValue(undefined);
  api.createAll = vi.fn().mockResolvedValue([]);
  return api;
}

describe('AnnouncementsService list classId authorization (H2)', () => {
  const student: AuthUser = {
    id: 'student-1',
    email: 's@example.com',
    role: Role.STUDENT,
    schoolId: 'school-a',
    firstName: 'Stu',
    lastName: 'Dent',
  };

  it('rejects classId outside classIdsForViewer', async () => {
    const Enrollment = mockModel({
      all: [{ classId: 'class-allowed' }],
    });
    const Announcement = mockModel({ all: [] });
    const prisma = { orm: { Enrollment, Announcement } };
    const service = new AnnouncementsService(prisma as never);

    await expect(
      service.list({ classId: 'class-forbidden' } as never, student),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(Announcement.all).not.toHaveBeenCalled();
  });

  it('narrows to allowed classId when present in viewer set', async () => {
    const Enrollment = mockModel({
      all: [{ classId: 'class-allowed' }],
    });
    const Announcement = mockModel({ all: [] });
    const prisma = { orm: { Enrollment, Announcement } };
    const service = new AnnouncementsService(prisma as never);

    await service.list({ classId: 'class-allowed' } as never, student);

    expect(Announcement.where).toHaveBeenCalled();
    expect(Announcement.all).toHaveBeenCalled();
  });
});

describe('AnnouncementsService parent + getOne scoping', () => {
  const parent: AuthUser = {
    id: 'parent-1',
    email: 'p@example.com',
    role: Role.PARENT,
    schoolId: 'school-a',
    firstName: 'Pat',
    lastName: 'Ent',
  };
  const student: AuthUser = {
    id: 'student-1',
    email: 's@example.com',
    role: Role.STUDENT,
    schoolId: 'school-a',
    firstName: 'Stu',
    lastName: 'Dent',
  };

  it('requires childId for parent list', async () => {
    const service = new AnnouncementsService({ orm: {} } as never);
    await expect(service.list({} as never, parent)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rejects parent list for unlinked child', async () => {
    const ParentLink = mockModel({ first: null });
    const Announcement = mockModel({ all: [] });
    const prisma = { orm: { ParentLink, Announcement } };
    const service = new AnnouncementsService(prisma as never);

    await expect(
      service.list({ childId: 'x' } as never, parent),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows parent getOne with linked child enrolled in the class', async () => {
    const row = {
      id: 'a1',
      classId: 'class-1',
      class: { schoolId: 'school-a', deletedAt: null },
    };
    const Announcement = mockModel({ first: row });
    const ParentLink = mockModel({
      first: { parentId: 'parent-1', childId: 'student-1' },
    });
    const Enrollment = mockModel({
      all: [{ classId: 'class-1' }],
    });
    const prisma = { orm: { Announcement, ParentLink, Enrollment } };
    const service = new AnnouncementsService(prisma as never);

    await expect(
      service.getOne('a1', parent, 'student-1'),
    ).resolves.toEqual(row);
  });

  it('rejects student getOne when not enrolled in announcement class', async () => {
    const Announcement = mockModel({
      first: {
        id: 'a1',
        classId: 'class-x',
        class: { schoolId: 'school-a', deletedAt: null },
      },
    });
    const Enrollment = mockModel({
      all: [{ classId: 'class-mine' }],
    });
    const prisma = { orm: { Announcement, Enrollment } };
    const service = new AnnouncementsService(prisma as never);

    await expect(service.getOne('a1', student)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});
