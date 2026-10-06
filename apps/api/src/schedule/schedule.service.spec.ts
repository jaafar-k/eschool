import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { Role, ScheduleSessionKind } from '@prisma/client';
import { ScheduleService } from './schedule.service';
import { AuthUser } from '../common/decorators';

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
    const prisma = {
      classRoom: {
        findFirst: jest.fn().mockResolvedValue({ id: 'class-1' }),
      },
      scheduleSession: { create: jest.fn() },
    };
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

    expect(prisma.scheduleSession.create).not.toHaveBeenCalled();
  });

  it('rejects teacher creating a session on a class they do not own', async () => {
    const teacher: AuthUser = { ...admin, id: 't1', role: Role.TEACHER };
    const prisma = {
      classRoom: { findFirst: jest.fn().mockResolvedValue(null) },
      scheduleSession: { create: jest.fn() },
    };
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

    expect(prisma.scheduleSession.create).not.toHaveBeenCalled();
  });

  it('creates a lesson when class is editable and range is valid', async () => {
    const created = { id: 'sess-1', title: 'Math' };
    const prisma = {
      classRoom: {
        findFirst: jest.fn().mockResolvedValue({ id: 'class-1' }),
      },
      scheduleSession: {
        create: jest.fn().mockResolvedValue(created),
      },
    };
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
    expect(prisma.scheduleSession.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          classId: 'class-1',
          kind: ScheduleSessionKind.LESSON,
          title: 'Math',
          subject: 'Math',
        }),
      }),
    );
  });

  it('rejects lesson create with empty subject', async () => {
    const prisma = {
      classRoom: {
        findFirst: jest.fn().mockResolvedValue({ id: 'class-1' }),
      },
      scheduleSession: { create: jest.fn() },
    };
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
    expect(prisma.scheduleSession.create).not.toHaveBeenCalled();
  });

  it('rejects linking a course that is not on the class', async () => {
    const prisma = {
      classRoom: {
        findFirst: jest.fn().mockResolvedValue({ id: 'class-1' }),
      },
      course: { findFirst: jest.fn().mockResolvedValue(null) },
      scheduleSession: { create: jest.fn() },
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
    expect(prisma.scheduleSession.create).not.toHaveBeenCalled();
  });

  it('allows breaks without a subject', async () => {
    const created = { id: 'break-1', kind: ScheduleSessionKind.BREAK };
    const prisma = {
      classRoom: {
        findFirst: jest.fn().mockResolvedValue({ id: 'class-1' }),
      },
      scheduleSession: { create: jest.fn().mockResolvedValue(created) },
    };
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

    expect(prisma.scheduleSession.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          kind: ScheduleSessionKind.BREAK,
          subject: '',
          courseId: null,
        }),
      }),
    );
  });

  it('rejects clearing subject when updating a lesson', async () => {
    const prisma = {
      scheduleSession: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'sess-1',
          classId: 'class-1',
          kind: ScheduleSessionKind.LESSON,
          subject: 'Math',
          startsAt: new Date('2026-10-06T10:00:00.000Z'),
          endsAt: new Date('2026-10-06T11:00:00.000Z'),
        }),
        update: jest.fn(),
      },
      classRoom: {
        findFirst: jest.fn().mockResolvedValue({ id: 'class-1' }),
      },
    };
    const service = makeService(prisma);

    await expect(
      service.update('sess-1', { subject: '  ' }, admin),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.scheduleSession.update).not.toHaveBeenCalled();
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
    const prisma = {
      classRoom: { findFirst: jest.fn() },
      scheduleHoliday: {
        findFirst: jest.fn(),
        create: jest.fn(),
      },
    };
    const service = new ScheduleService(prisma as never);

    await expect(
      service.createHoliday(
        { date: '2026-12-25', name: 'Christmas' },
        teacher,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.scheduleHoliday.create).not.toHaveBeenCalled();
  });

  it('allows teachers to create a holiday for a class they own', async () => {
    const created = { id: 'hol-1', name: 'Field trip' };
    const prisma = {
      classRoom: {
        findFirst: jest.fn().mockResolvedValue({ id: 'class-1' }),
      },
      scheduleHoliday: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue(created),
      },
    };
    const service = new ScheduleService(prisma as never);

    const result = await service.createHoliday(
      { date: '2026-11-01', name: 'Field trip', classId: 'class-1' },
      teacher,
    );

    expect(result).toEqual(created);
    expect(prisma.scheduleHoliday.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          schoolId: 'school-a',
          classId: 'class-1',
          name: 'Field trip',
        }),
      }),
    );
  });

  it('rejects duplicate holidays for the same day and scope', async () => {
    const admin: AuthUser = {
      ...teacher,
      id: 'admin-1',
      role: Role.ADMIN,
    };
    const prisma = {
      scheduleHoliday: {
        findFirst: jest.fn().mockResolvedValue({ id: 'existing' }),
        create: jest.fn(),
      },
    };
    const service = new ScheduleService(prisma as never);

    await expect(
      service.createHoliday({ date: '2026-12-25', name: 'Holiday' }, admin),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.scheduleHoliday.create).not.toHaveBeenCalled();
  });

  it('rejects invalid holiday dates', async () => {
    const admin: AuthUser = {
      ...teacher,
      id: 'admin-1',
      role: Role.ADMIN,
    };
    const prisma = {
      scheduleHoliday: { findFirst: jest.fn(), create: jest.fn() },
    };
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
    const service = new ScheduleService({} as never);
    await expect(service.list({} as never, parent)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rejects student list filter for a foreign classId', async () => {
    const prisma = {
      enrollment: {
        findMany: jest.fn().mockResolvedValue([{ classId: 'class-mine' }]),
      },
      scheduleSession: { findMany: jest.fn() },
    };
    const service = new ScheduleService(prisma as never);

    await expect(
      service.list({ classId: 'class-other' } as never, student),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.scheduleSession.findMany).not.toHaveBeenCalled();
  });

  it('rejects student getOne when not enrolled', async () => {
    const prisma = {
      scheduleSession: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'sess-1',
          classId: 'class-x',
        }),
      },
      enrollment: { findUnique: jest.fn().mockResolvedValue(null) },
    };
    const service = new ScheduleService(prisma as never);

    await expect(service.getOne('sess-1', student)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rejects teacher getOne for a class they do not own', async () => {
    const prisma = {
      scheduleSession: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'sess-1',
          classId: 'class-x',
        }),
      },
      classRoom: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    const service = new ScheduleService(prisma as never);

    await expect(service.getOne('sess-1', teacher)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rejects holiday list classId for unenrolled students', async () => {
    const prisma = {
      enrollment: { findUnique: jest.fn().mockResolvedValue(null) },
      scheduleHoliday: { findMany: jest.fn() },
    };
    const service = new ScheduleService(prisma as never);

    await expect(
      service.listHolidays(
        { from: '2030-01-01', to: '2030-01-31', classId: 'class-x' },
        student,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.scheduleHoliday.findMany).not.toHaveBeenCalled();
  });
});
