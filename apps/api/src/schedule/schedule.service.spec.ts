vi.mock('../prisma/query-helpers.js', () => ({
  classIdsForSchool: vi.fn(async () => ['class-1', 'class-mine', 'class-x', 'class-other']),
  classIdsOwnedByTeacher: vi.fn(async () => ['class-1']),
}));

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { Role, ScheduleSessionKind } from '../prisma/enums.js';
import { ScheduleService } from './schedule.service.js';
import { AuthUser } from '../common/decorators.js';

function makeChain(terminals: Record<string, unknown> = {}) {
  const chain: Record<string, unknown> = {};
  const self = () => chain;
  for (const m of [
    'where',
    'include',
    'select',
    'orderBy',
    'limit',
    'offset',
    'groupBy',
  ]) {
    chain[m] = vi.fn(self);
  }
  chain.first = vi.fn().mockResolvedValue(null);
  chain.all = vi.fn().mockResolvedValue([]);
  chain.aggregate = vi.fn().mockResolvedValue({ n: 0 });
  chain.create = vi.fn().mockResolvedValue({});
  chain.update = vi.fn().mockResolvedValue({});
  chain.updateAndCount = vi.fn().mockResolvedValue(0);
  Object.assign(chain, terminals);
  return chain;
}

describe('ScheduleService create validation', () => {
  const admin: AuthUser = {
    id: 'admin-1',
    email: 'a@example.com',
    role: Role.ADMIN,
    schoolId: 'school-a',
    firstName: 'Ada',
    lastName: 'Min',
  };

  function makeService(prisma: Record<string, unknown>) {
    return new ScheduleService(prisma as never);
  }

  it('rejects sessions where end is not after start', async () => {
    const classRoom = makeChain({
      first: vi.fn().mockResolvedValue({ id: 'class-1' }),
    });
    const scheduleSession = makeChain({ create: vi.fn() });
    const prisma = { orm: { ClassRoom: classRoom, ScheduleSession: scheduleSession } };
    const service = makeService(prisma);

    await expect(
      service.create(
        {
          classId: 'class-1',
          title: 'Math',
          subject: 'Math',
          startsAt: '2026-10-06T10:00:00.000Z',
          endsAt: '2026-10-06T10:00:00.000Z',
        },
        admin,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(scheduleSession.create).not.toHaveBeenCalled();
  });

  it('rejects teacher creating a session on a class they do not own', async () => {
    const teacher: AuthUser = { ...admin, id: 't1', role: Role.TEACHER };
    const classRoom = makeChain({
      first: vi.fn().mockResolvedValue(null),
    });
    const scheduleSession = makeChain({ create: vi.fn() });
    const prisma = { orm: { ClassRoom: classRoom, ScheduleSession: scheduleSession } };
    const service = makeService(prisma);

    await expect(
      service.create(
        {
          classId: 'foreign-class',
          title: 'Math',
          subject: 'Math',
          startsAt: '2026-10-06T10:00:00.000Z',
          endsAt: '2026-10-06T11:00:00.000Z',
        },
        teacher,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(scheduleSession.create).not.toHaveBeenCalled();
  });

  it('creates a lesson when class is editable and range is valid', async () => {
    const created = { id: 'sess-1', title: 'Math' };
    const classRoom = makeChain({
      first: vi.fn().mockResolvedValue({ id: 'class-1' }),
    });
    const scheduleSession = makeChain({
      create: vi.fn().mockResolvedValue(created),
      first: vi.fn().mockResolvedValue(created),
    });
    const prisma = { orm: { ClassRoom: classRoom, ScheduleSession: scheduleSession } };
    const service = makeService(prisma);

    const result = await service.create(
      {
        classId: 'class-1',
        kind: ScheduleSessionKind.LESSON,
        title: 'Math',
        subject: 'Math',
        startsAt: '2026-10-06T10:00:00.000Z',
        endsAt: '2026-10-06T11:00:00.000Z',
      },
      admin,
    );

    expect(result).toEqual(created);
    expect(scheduleSession.create).toHaveBeenCalledWith(
      expect.objectContaining({
        classId: 'class-1',
        kind: ScheduleSessionKind.LESSON,
        title: 'Math',
        subject: 'Math',
      }),
    );
  });

  it('rejects lesson create with empty subject', async () => {
    const classRoom = makeChain({
      first: vi.fn().mockResolvedValue({ id: 'class-1' }),
    });
    const scheduleSession = makeChain({ create: vi.fn() });
    const prisma = { orm: { ClassRoom: classRoom, ScheduleSession: scheduleSession } };
    const service = makeService(prisma);

    await expect(
      service.create(
        {
          classId: 'class-1',
          title: 'Untitled',
          subject: '   ',
          startsAt: '2026-10-06T10:00:00.000Z',
          endsAt: '2026-10-06T11:00:00.000Z',
        },
        admin,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(scheduleSession.create).not.toHaveBeenCalled();
  });

  it('rejects linking a course that is not on the class', async () => {
    const classRoom = makeChain({
      first: vi.fn().mockResolvedValue({ id: 'class-1' }),
    });
    const course = makeChain({ first: vi.fn().mockResolvedValue(null) });
    const scheduleSession = makeChain({ create: vi.fn() });
    const prisma = {
      orm: {
        ClassRoom: classRoom,
        Course: course,
        ScheduleSession: scheduleSession,
      },
    };
    const service = makeService(prisma);

    await expect(
      service.create(
        {
          classId: 'class-1',
          title: 'Math',
          subject: 'Math',
          courseId: 'course-elsewhere',
          startsAt: '2026-10-06T10:00:00.000Z',
          endsAt: '2026-10-06T11:00:00.000Z',
        },
        admin,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(scheduleSession.create).not.toHaveBeenCalled();
  });

  it('allows breaks without a subject', async () => {
    const created = { id: 'break-1', kind: ScheduleSessionKind.BREAK };
    const classRoom = makeChain({
      first: vi.fn().mockResolvedValue({ id: 'class-1' }),
    });
    const scheduleSession = makeChain({
      create: vi.fn().mockResolvedValue(created),
      first: vi.fn().mockResolvedValue(created),
    });
    const prisma = { orm: { ClassRoom: classRoom, ScheduleSession: scheduleSession } };
    const service = makeService(prisma);

    await service.create(
      {
        classId: 'class-1',
        kind: ScheduleSessionKind.BREAK,
        title: 'Recess',
        startsAt: '2026-10-06T10:00:00.000Z',
        endsAt: '2026-10-06T10:15:00.000Z',
      },
      admin,
    );

    expect(scheduleSession.create).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: ScheduleSessionKind.BREAK,
        subject: '',
        courseId: null,
      }),
    );
  });

  it('rejects clearing subject when updating a lesson', async () => {
    const scheduleSession = makeChain({
      first: vi.fn().mockResolvedValue({
        id: 'sess-1',
        classId: 'class-1',
        kind: ScheduleSessionKind.LESSON,
        subject: 'Math',
        startsAt: new Date('2026-10-06T10:00:00.000Z'),
        endsAt: new Date('2026-10-06T11:00:00.000Z'),
      }),
      update: vi.fn(),
    });
    const classRoom = makeChain({
      first: vi.fn().mockResolvedValue({ id: 'class-1' }),
    });
    const prisma = {
      orm: { ScheduleSession: scheduleSession, ClassRoom: classRoom },
    };
    const service = makeService(prisma);

    await expect(
      service.update('sess-1', { subject: '  ' }, admin),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(scheduleSession.update).not.toHaveBeenCalled();
  });
});

describe('ScheduleService holiday scoping', () => {
  const teacher: AuthUser = {
    id: 't1',
    email: 't@example.com',
    role: Role.TEACHER,
    schoolId: 'school-a',
    firstName: 'Tea',
    lastName: 'Cher',
  };

  it('blocks teachers from creating school-wide holidays', async () => {
    const classRoom = makeChain();
    const scheduleHoliday = makeChain({
      first: vi.fn(),
      create: vi.fn(),
    });
    const prisma = {
      orm: { ClassRoom: classRoom, ScheduleHoliday: scheduleHoliday },
    };
    const service = new ScheduleService(prisma as never);

    await expect(
      service.createHoliday(
        { date: '2026-12-25', name: 'Christmas' },
        teacher,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(scheduleHoliday.create).not.toHaveBeenCalled();
  });

  it('allows teachers to create a holiday for a class they own', async () => {
    const created = { id: 'hol-1', name: 'Field trip' };
    const classRoom = makeChain({
      first: vi.fn().mockResolvedValue({ id: 'class-1' }),
    });
    const scheduleHoliday = makeChain({
      first: vi
        .fn()
        .mockResolvedValueOnce(null) // duplicate check
        .mockResolvedValue(created), // requireHoliday refetch
      create: vi.fn().mockResolvedValue(created),
    });
    const prisma = {
      orm: { ClassRoom: classRoom, ScheduleHoliday: scheduleHoliday },
    };
    const service = new ScheduleService(prisma as never);

    const result = await service.createHoliday(
      { date: '2026-11-01', name: 'Field trip', classId: 'class-1' },
      teacher,
    );

    expect(result).toEqual(created);
    expect(scheduleHoliday.create).toHaveBeenCalledWith(
      expect.objectContaining({
        schoolId: 'school-a',
        classId: 'class-1',
        name: 'Field trip',
      }),
    );
  });

  it('rejects duplicate holidays for the same day and scope', async () => {
    const admin: AuthUser = {
      ...teacher,
      id: 'admin-1',
      role: Role.ADMIN,
    };
    const scheduleHoliday = makeChain({
      first: vi.fn().mockResolvedValue({ id: 'existing' }),
      create: vi.fn(),
    });
    const prisma = { orm: { ScheduleHoliday: scheduleHoliday } };
    const service = new ScheduleService(prisma as never);

    await expect(
      service.createHoliday({ date: '2026-12-25', name: 'Holiday' }, admin),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(scheduleHoliday.create).not.toHaveBeenCalled();
  });

  it('rejects invalid holiday dates', async () => {
    const admin: AuthUser = {
      ...teacher,
      id: 'admin-1',
      role: Role.ADMIN,
    };
    const scheduleHoliday = makeChain({
      first: vi.fn(),
      create: vi.fn(),
    });
    const prisma = { orm: { ScheduleHoliday: scheduleHoliday } };
    const service = new ScheduleService(prisma as never);

    await expect(
      service.createHoliday({ date: 'not-a-date', name: 'Bad' }, admin),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('ScheduleService read scoping', () => {
  const student: AuthUser = {
    id: 'student-1',
    email: 's@example.com',
    role: Role.STUDENT,
    schoolId: 'school-a',
    firstName: 'Stu',
    lastName: 'Dent',
  };
  const parent: AuthUser = {
    ...student,
    id: 'parent-1',
    role: Role.PARENT,
  };
  const teacher: AuthUser = {
    ...student,
    id: 'teacher-1',
    role: Role.TEACHER,
  };

  it('requires childId for parent schedule list', async () => {
    const service = new ScheduleService({ orm: {} } as never);
    await expect(service.list({} as never, parent)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rejects student list filter for a foreign classId', async () => {
    const enrollment = makeChain({
      all: vi.fn().mockResolvedValue([{ classId: 'class-mine' }]),
    });
    const scheduleSession = makeChain({ all: vi.fn() });
    const prisma = {
      orm: { Enrollment: enrollment, ScheduleSession: scheduleSession },
    };
    const service = new ScheduleService(prisma as never);

    await expect(
      service.list({ classId: 'class-other' } as never, student),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(scheduleSession.all).not.toHaveBeenCalled();
  });

  it('rejects student getOne when not enrolled', async () => {
    const scheduleSession = makeChain({
      first: vi.fn().mockResolvedValue({
        id: 'sess-1',
        classId: 'class-x',
      }),
    });
    const enrollment = makeChain({
      first: vi.fn().mockResolvedValue(null),
    });
    const prisma = {
      orm: { ScheduleSession: scheduleSession, Enrollment: enrollment },
    };
    const service = new ScheduleService(prisma as never);

    await expect(service.getOne('sess-1', student)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rejects teacher getOne for a class they do not own', async () => {
    const scheduleSession = makeChain({
      first: vi.fn().mockResolvedValue({
        id: 'sess-1',
        classId: 'class-x',
      }),
    });
    const classRoom = makeChain({
      first: vi.fn().mockResolvedValue(null),
    });
    const prisma = {
      orm: { ScheduleSession: scheduleSession, ClassRoom: classRoom },
    };
    const service = new ScheduleService(prisma as never);

    await expect(service.getOne('sess-1', teacher)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rejects holiday list classId for unenrolled students', async () => {
    const enrollment = makeChain({
      first: vi.fn().mockResolvedValue(null),
    });
    const scheduleHoliday = makeChain({ all: vi.fn() });
    const prisma = {
      orm: { Enrollment: enrollment, ScheduleHoliday: scheduleHoliday },
    };
    const service = new ScheduleService(prisma as never);

    await expect(
      service.listHolidays(
        { from: '2030-01-01', to: '2030-01-31', classId: 'class-x' },
        student,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(scheduleHoliday.all).not.toHaveBeenCalled();
  });
});

describe('ScheduleService list teacherId for ORG_ADMIN', () => {
  const orgAdmin: AuthUser = {
    id: 'org-1',
    email: 'org@example.com',
    role: Role.ORG_ADMIN,
    schoolId: 'school-a',
    firstName: 'Org',
    lastName: 'Admin',
  };

  it('applies teacher course filter when ORG_ADMIN passes teacherId', async () => {
    const user = makeChain({
      first: vi.fn().mockResolvedValue({ id: 'teacher-samir' }),
    });
    const course = makeChain({
      all: vi.fn().mockResolvedValue([{ id: 'course-phys' }]),
    });
    const scheduleSession = makeChain({
      all: vi.fn().mockResolvedValue([]),
    });
    const prisma = {
      orm: {
        User: user,
        Course: course,
        ScheduleSession: scheduleSession,
      },
    };
    const service = new ScheduleService(prisma as never);

    await service.list(
      {
        from: '2026-10-12T00:00:00.000Z',
        to: '2026-10-19T00:00:00.000Z',
        teacherId: 'teacher-samir',
        kind: 'all',
      },
      orgAdmin,
    );

    expect(user.where).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'teacher-samir',
        role: Role.TEACHER,
      }),
    );
    expect(course.where).toHaveBeenCalledWith(
      expect.objectContaining({ teacherId: 'teacher-samir' }),
    );
  });
});
