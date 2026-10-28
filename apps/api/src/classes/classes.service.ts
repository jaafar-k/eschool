import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, or } from '@prisma/orm-sqlite/orm-client';
import { Role } from '../prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { newId } from '../prisma/ids.js';
import {
  CreateClassDto,
  CreateClassGroupDto,
  EnrollDto,
  ListClassesQueryDto,
  ListClassGroupsQueryDto,
  ParentLinkDto,
  UpdateClassDto,
  UpdateClassGroupDto,
} from './dto.js';
import { AuthUser, userSafeFields } from '../common/decorators.js';
import { teacherOwnsClassRoom, assertSchoolTeacher } from '../common/teacher-access.js';
import { classIdsForSchool } from '../prisma/query-helpers.js';
import { AuditService } from '../audit/audit.service.js';
import {
  emptyImportResult,
  parseCsv,
  requireHeaders,
  toCsv,
  type CsvImportResult,
} from '../common/csv.js';
import { fromIntBool } from '../prisma/dates.js';

@Injectable()
export class ClassesService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  async findAll(query: ListClassesQueryDto, actor: AuthUser) {
    let q = this.prisma.orm.ClassRoom.where({ schoolId: actor.schoolId }).where(
      (r) => r.deletedAt.isNull(),
    );
    if (actor.role === Role.TEACHER) {
      q = q.where(teacherOwnsClassRoom(actor.id));
    }
    const search = query.q?.trim();
    if (search) {
      const like = `%${search}%`;
      q = q.where((r) =>
        or(
          r.name.like(like),
          r.sectionCode.like(like),
          r.gradeLevel.like(like),
          r.group.some((g) => g.name.like(like)),
        ),
      );
    }

    const limit = Math.min(Math.max(query.limit ?? 50, 1), 100);
    const offset = Math.max(query.offset ?? 0, 0);
    const desc = query.dir === 'desc';
    const sort = query.sort ?? 'group';

    let listQ = q
      .include('group', (g) => g.select('id', 'name', 'gradeLevel'))
      .include('teacher', (t) =>
        t.select('id', 'firstName', 'lastName', 'email'),
      )
      .include('enrollments', (e) => e.count());

    if (sort === 'section') {
      listQ = listQ.orderBy([
        (r) => (desc ? r.name.desc() : r.name.asc()),
        (r) => r.group.sortOrder.asc(),
      ]);
    } else if (sort === 'grade') {
      listQ = listQ.orderBy([
        (r) => (desc ? r.gradeLevel.desc() : r.gradeLevel.asc()),
        (r) => r.name.asc(),
      ]);
    } else {
      listQ = listQ.orderBy([
        (r) =>
          desc ? r.group.sortOrder.desc() : r.group.sortOrder.asc(),
        (r) => (desc ? r.group.name.desc() : r.group.name.asc()),
        (r) => r.name.asc(),
      ]);
    }

    const [countRow, rows] = await Promise.all([
      q.aggregate((a) => ({ n: a.count() })),
      listQ.limit(limit).offset(offset).all(),
    ]);

    const classes = rows.map(({ enrollments, ...rest }) => ({
      ...rest,
      _count: { enrollments },
    }));
    const total = countRow.n;
    return {
      classes,
      total,
      hasMore: offset + classes.length < total,
      limit,
      offset,
    };
  }

  /** Main classes with nested sections (teacher-scoped). */
  async findGroups(query: ListClassGroupsQueryDto, actor: AuthUser) {
    let q = this.prisma.orm.ClassGroup.where({
      schoolId: actor.schoolId,
    }).where((g) => g.deletedAt.isNull());

    if (actor.role === Role.TEACHER) {
      // Only groups that have at least one owned section (stable under pagination)
      q = q.where((g) => g.sections.some(teacherOwnsClassRoom(actor.id)));
    }

    const search = query.q?.trim();
    if (search) {
      const like = `%${search}%`;
      q = q.where((g) =>
        or(g.name.like(like), g.gradeLevel.like(like)),
      );
    }

    const limit = Math.min(Math.max(query.limit ?? 50, 1), 100);
    const offset = Math.max(query.offset ?? 0, 0);

    const listQ = q
      .include('sections', (sec) => {
        let s = sec.where((r) => r.deletedAt.isNull());
        if (actor.role === Role.TEACHER) {
          s = s.where(teacherOwnsClassRoom(actor.id));
        }
        return s
          .include('teacher', (t) =>
            t.select('id', 'firstName', 'lastName', 'email'),
          )
          .include('enrollments', (e) => e.count())
          .orderBy((r) => r.name.asc());
      })
      .orderBy([(g) => g.sortOrder.asc(), (g) => g.name.asc()]);

    const [countRow, groups] = await Promise.all([
      q.aggregate((a) => ({ n: a.count() })),
      listQ.limit(limit).offset(offset).all(),
    ]);

    const mapped = groups.map((g) => ({
      ...g,
      sections: g.sections.map(({ enrollments, ...sec }) => ({
        ...sec,
        _count: { enrollments },
      })),
    }));
    const total = countRow.n;
    return {
      groups: mapped,
      total,
      hasMore: offset + mapped.length < total,
      limit,
      offset,
    };
  }

  async createGroup(dto: CreateClassGroupDto, actor: AuthUser) {
    return this.prisma.orm.ClassGroup.create({
      id: newId(),
      name: dto.name,
      gradeLevel: dto.gradeLevel ?? null,
      sortOrder: dto.sortOrder ?? 0,
      schoolId: actor.schoolId,
    });
  }

  async updateGroup(id: string, dto: UpdateClassGroupDto, actor: AuthUser) {
    const existing = await this.prisma.orm.ClassGroup.where({
      id,
      schoolId: actor.schoolId,
    })
      .where((g) => g.deletedAt.isNull())
      .first();
    if (!existing) throw new NotFoundException('Class group not found');
    return this.prisma.orm.ClassGroup.where({ id }).update({
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.gradeLevel !== undefined ? { gradeLevel: dto.gradeLevel } : {}),
      ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
    });
  }

  async removeGroup(id: string, actor: AuthUser) {
    const existing = await this.prisma.orm.ClassGroup.where({
      id,
      schoolId: actor.schoolId,
    })
      .where((g) => g.deletedAt.isNull())
      .first();
    if (!existing) throw new NotFoundException('Class group not found');
    const now = new Date();
    await this.prisma.transaction(async (tx) => {
      await tx.orm.ClassRoom.where({ groupId: id, schoolId: actor.schoolId })
        .where((r) => r.deletedAt.isNull())
        .update({ deletedAt: now });
      await tx.orm.ClassGroup.where({ id }).update({ deletedAt: now });
    });
    return { ok: true };
  }

  async bulkRemoveGroups(ids: string[], actor: AuthUser) {
    const groups = await this.prisma.orm.ClassGroup.where((g) => g.id.in(ids))
      .where({ schoolId: actor.schoolId })
      .where((g) => g.deletedAt.isNull())
      .select('id')
      .all();
    if (!groups.length) throw new NotFoundException('No class groups found');
    const groupIds = groups.map((g) => g.id);
    const now = new Date();
    await this.prisma.transaction(async (tx) => {
      await tx.orm.ClassRoom.where((r) => r.groupId.in(groupIds))
        .where({ schoolId: actor.schoolId })
        .where((r) => r.deletedAt.isNull())
        .update({ deletedAt: now });
      await tx.orm.ClassGroup.where((g) => g.id.in(groupIds)).update({
        deletedAt: now,
      });
    });
    return { ok: true, count: groupIds.length };
  }

  /** Teacher may access if ClassRoom.teacherId or any Course.teacherId matches. */
  private async assertClassAccess(id: string, actor: AuthUser) {
    let q = this.prisma.orm.ClassRoom.where({
      id,
      schoolId: actor.schoolId,
    }).where((r) => r.deletedAt.isNull());
    if (actor.role === Role.TEACHER) {
      q = q.where(teacherOwnsClassRoom(actor.id));
    }
    const cls = await q
      .include('enrollments', (e) =>
        e.include('student', (s) =>
          s.select('id', 'firstName', 'lastName', 'email', 'role', 'deletedAt'),
        ),
      )
      .include('teacher', (t) =>
        t.select('id', 'firstName', 'lastName', 'email'),
      )
      .first();
    if (!cls) throw new NotFoundException('Class not found');
    // Filter soft-deleted students in memory (to-one student fields are Orderable-only)
    return {
      ...cls,
      enrollments: cls.enrollments.filter((e) => e.student && !e.student.deletedAt),
    };
  }

  async findOne(id: string, actor: AuthUser) {
    return this.assertClassAccess(id, actor);
  }

  async listStudents(classId: string, actor: AuthUser) {
    const cls = await this.assertClassAccess(classId, actor);
    return cls.enrollments.map((e) => e.student);
  }

  async studentProgress(
    classId: string,
    studentId: string,
    actor: AuthUser,
  ) {
    const cls = await this.assertClassAccess(classId, actor);
    const enrolled = cls.enrollments.find((e) => e.studentId === studentId);
    if (!enrolled) throw new NotFoundException('Student not in class');

    const assignments = await this.prisma.orm.Assignment.where({
      classId,
    })
      .where((a) => a.deletedAt.isNull())
      .include('completions', (c) =>
        c
          .where({ studentId })
          .select('id', 'done', 'updatedAt'),
      )
      .orderBy((a) => a.dueAt.asc())
      .all();

    const grades = await this.prisma.orm.GradeEntry.where({
      classId,
      studentId,
    })
      .where((g) => g.deletedAt.isNull())
      .include('course', (c) => c.select('id', 'name'))
      .include('semester', (s) => s.select('id', 'name', 'sortOrder'))
      .orderBy((g) => g.datedAt.desc())
      .all();

    return {
      student: enrolled.student,
      class: { id: cls.id, name: cls.name },
      assignments: assignments.map((a) => ({
        id: a.id,
        type: a.type,
        title: a.title,
        subject: a.subject,
        dueAt: a.dueAt,
        done: fromIntBool(a.completions[0]?.done) ?? false,
        completionId: a.completions[0]?.id ?? null,
      })),
      grades,
    };
  }

  async create(dto: CreateClassDto, actor: AuthUser) {
    if (dto.groupId) {
      const group = await this.prisma.orm.ClassGroup.where({
        id: dto.groupId,
        schoolId: actor.schoolId,
      })
        .where((g) => g.deletedAt.isNull())
        .first();
      if (!group) throw new NotFoundException('Class group not found');
    }
    if (dto.teacherId) {
      await assertSchoolTeacher(this.prisma, dto.teacherId, actor.schoolId);
    }
    const created = await this.prisma.orm.ClassRoom.create({
      id: newId(),
      name: dto.name,
      gradeLevel: dto.gradeLevel ?? null,
      sectionCode: dto.sectionCode ?? null,
      groupId: dto.groupId ?? null,
      teacherId: dto.teacherId ?? null,
      schoolId: actor.schoolId,
    });
    return this.prisma.orm.ClassRoom.where({ id: created.id })
      .include('group', (g) => g.select('id', 'name', 'gradeLevel'))
      .first();
  }

  async update(id: string, dto: UpdateClassDto, actor: AuthUser) {
    await this.findOne(id, actor);
    if (dto.groupId) {
      const group = await this.prisma.orm.ClassGroup.where({
        id: dto.groupId,
        schoolId: actor.schoolId,
      })
        .where((g) => g.deletedAt.isNull())
        .first();
      if (!group) throw new NotFoundException('Class group not found');
    }
    if (dto.teacherId) {
      await assertSchoolTeacher(this.prisma, dto.teacherId, actor.schoolId);
    }
    await this.prisma.orm.ClassRoom.where({ id }).update({
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.gradeLevel !== undefined ? { gradeLevel: dto.gradeLevel } : {}),
      ...(dto.sectionCode !== undefined ? { sectionCode: dto.sectionCode } : {}),
      ...(dto.groupId !== undefined ? { groupId: dto.groupId } : {}),
      ...(dto.teacherId !== undefined ? { teacherId: dto.teacherId } : {}),
    });
    return this.prisma.orm.ClassRoom.where({ id })
      .include('group', (g) => g.select('id', 'name', 'gradeLevel'))
      .first();
  }

  async remove(id: string, actor: AuthUser) {
    await this.findOne(id, actor);
    await this.prisma.orm.ClassRoom.where({ id }).update({
      deletedAt: new Date(),
    });
    return { ok: true };
  }

  async bulkRemove(ids: string[], actor: AuthUser) {
    const count = await this.prisma.orm.ClassRoom.where((r) => r.id.in(ids))
      .where({ schoolId: actor.schoolId })
      .where((r) => r.deletedAt.isNull())
      .updateAndCount({ deletedAt: new Date() });
    return { ok: true, count };
  }

  async enroll(classId: string, dto: EnrollDto, actor: AuthUser) {
    await this.findOne(classId, actor);
    const student = await this.prisma.orm.User.where({
      id: dto.studentId,
      schoolId: actor.schoolId,
      role: Role.STUDENT,
    })
      .where((u) => u.deletedAt.isNull())
      .first();
    if (!student) throw new NotFoundException('Student not found');
    const enrollment = await this.prisma.orm.Enrollment.where({
      classId,
      studentId: dto.studentId,
    }).upsert({
      create: {
        id: newId(),
        classId,
        studentId: dto.studentId,
      },
      update: {},
    });
    await this.audit.log({
      schoolId: actor.schoolId,
      actorId: actor.id,
      action: 'ENROLLMENT_CREATE',
      entityType: 'Enrollment',
      entityId: enrollment.id,
      summary: `Enrolled ${student.email} in class ${classId}`,
    });
    return enrollment;
  }

  async unenroll(classId: string, studentId: string, actor: AuthUser) {
    await this.findOne(classId, actor);
    const enrollment = await this.prisma.orm.Enrollment.where({
      classId,
      studentId,
    }).first();
    if (!enrollment) throw new NotFoundException('Enrollment not found');
    await this.prisma.orm.Enrollment.where({ id: enrollment.id }).delete();
    await this.audit.log({
      schoolId: actor.schoolId,
      actorId: actor.id,
      action: 'ENROLLMENT_DELETE',
      entityType: 'Enrollment',
      entityId: enrollment.id,
      summary: `Unenrolled student ${studentId} from class ${classId}`,
    });
    return { ok: true };
  }

  async exportEnrollmentsCsv(actor: AuthUser): Promise<string> {
    const classIds = await classIdsForSchool(this.prisma, actor.schoolId);
    if (classIds.length === 0) {
      await this.audit.log({
        schoolId: actor.schoolId,
        actorId: actor.id,
        action: 'ENROLLMENT_EXPORT',
        entityType: 'Enrollment',
        summary: `Exported 0 enrollments to CSV`,
        metadata: { count: 0 },
      });
      return toCsv(
        [
          'studentEmail',
          'studentFirstName',
          'studentLastName',
          'classId',
          'className',
          'groupName',
        ],
        [],
      );
    }
    const activeStudents = await this.prisma.orm.User.where({
      schoolId: actor.schoolId,
      role: Role.STUDENT,
    })
      .where((u) => u.deletedAt.isNull())
      .select('id')
      .all();
    const studentIds = activeStudents.map((s) => s.id);
    if (studentIds.length === 0) {
      return toCsv(
        [
          'studentEmail',
          'studentFirstName',
          'studentLastName',
          'classId',
          'className',
          'groupName',
        ],
        [],
      );
    }
    const rows = await this.prisma.orm.Enrollment.where((e) =>
      and(e.classId.in(classIds), e.studentId.in(studentIds)),
    )
      .include('student', (s) =>
        s.select('email', 'firstName', 'lastName'),
      )
      .include('class', (c) =>
        c
          .select('id', 'name', 'sectionCode')
          .include('group', (g) => g.select('name')),
      )
      .all();
    // Sort in memory - to-one orderBy fields are Orderable-only for filters, but
    // orderBy on relations may still work; keep stable sort here for safety.
    rows.sort((a, b) => {
      const an = a.class?.name ?? '';
      const bn = b.class?.name ?? '';
      if (an !== bn) return an.localeCompare(bn);
      return (a.student?.lastName ?? '').localeCompare(b.student?.lastName ?? '');
    });
    const csv = toCsv(
      [
        'studentEmail',
        'studentFirstName',
        'studentLastName',
        'classId',
        'className',
        'groupName',
      ],
      rows.map((r) => [
        r.student?.email ?? '',
        r.student?.firstName ?? '',
        r.student?.lastName ?? '',
        r.class?.id ?? '',
        r.class ? r.class.sectionCode || r.class.name : '',
        r.class?.group?.name ?? '',
      ]),
    );
    await this.audit.log({
      schoolId: actor.schoolId,
      actorId: actor.id,
      action: 'ENROLLMENT_EXPORT',
      entityType: 'Enrollment',
      summary: `Exported ${rows.length} enrollments to CSV`,
      metadata: { count: rows.length },
    });
    return csv;
  }

  async importEnrollmentsCsv(
    buffer: Buffer,
    actor: AuthUser,
  ): Promise<CsvImportResult> {
    let parsed: ReturnType<typeof parseCsv>;
    try {
      parsed = parseCsv(buffer.toString('utf8'));
      requireHeaders(parsed.headers, ['studentEmail']);
      if (!parsed.headers.includes('classId') && !parsed.headers.includes('className')) {
        throw new Error('CSV must include classId or className');
      }
    } catch (e) {
      throw new BadRequestException(
        e instanceof Error ? e.message : 'Invalid CSV',
      );
    }

    const result = emptyImportResult();
    type Pending = {
      row: number;
      email: string;
      classId: string;
      className: string;
      groupName: string;
    };
    const pending: Pending[] = [];

    let rowNum = 1;
    for (const row of parsed.rows) {
      rowNum++;
      const email = (row.studentEmail || '').toLowerCase().trim();
      const classId = (row.classId || '').trim();
      const className = (row.className || '').trim();
      const groupName = (row.groupName || '').trim();

      if (!email) {
        result.errors.push({ row: rowNum, message: 'studentEmail required' });
        continue;
      }
      pending.push({ row: rowNum, email, classId, className, groupName });
    }

    if (!pending.length) {
      await this.audit.log({
        schoolId: actor.schoolId,
        actorId: actor.id,
        action: 'ENROLLMENT_IMPORT',
        entityType: 'Enrollment',
        summary: `Imported enrollments CSV (created 0, skipped 0, errors ${result.errors.length})`,
        metadata: {
          created: 0,
          skipped: 0,
          errorCount: result.errors.length,
        },
      });
      return result;
    }

    // Prefetch students, classes, groups, and existing enrollments once
    const emails = [...new Set(pending.map((p) => p.email))];
    const students = await this.prisma.orm.User.where({
      schoolId: actor.schoolId,
      role: Role.STUDENT,
    })
      .where((u) => u.deletedAt.isNull())
      .where((u) => u.email.in(emails))
      .select('id', 'email')
      .all();
    const studentByEmail = new Map(students.map((s) => [s.email, s]));

    const classes = await this.prisma.orm.ClassRoom.where({
      schoolId: actor.schoolId,
    })
      .where((r) => r.deletedAt.isNull())
      .select('id', 'name', 'sectionCode', 'groupId')
      .all();
    const classById = new Map(classes.map((c) => [c.id, c]));
    const classesByLabel = new Map<string, typeof classes>();
    for (const c of classes) {
      for (const label of [c.name, c.sectionCode].filter(Boolean) as string[]) {
        const list = classesByLabel.get(label) ?? [];
        list.push(c);
        classesByLabel.set(label, list);
      }
    }

    const groupNames = [
      ...new Set(pending.map((p) => p.groupName).filter(Boolean)),
    ];
    const groups =
      groupNames.length === 0
        ? []
        : await this.prisma.orm.ClassGroup.where({
            schoolId: actor.schoolId,
          })
            .where((g) => g.deletedAt.isNull())
            .where((g) => g.name.in(groupNames))
            .select('id', 'name')
            .all();
    const groupIdsByName = new Map<string, string[]>();
    for (const g of groups) {
      const list = groupIdsByName.get(g.name) ?? [];
      list.push(g.id);
      groupIdsByName.set(g.name, list);
    }

    const studentIds = students.map((s) => s.id);
    const classIds = classes.map((c) => c.id);
    const existingEnrollments =
      studentIds.length === 0 || classIds.length === 0
        ? []
        : await this.prisma.orm.Enrollment.where((e) =>
            e.studentId.in(studentIds),
          )
            .where((e) => e.classId.in(classIds))
            .select('classId', 'studentId')
            .all();
    const enrolledPairs = new Set(
      existingEnrollments.map((e) => `${e.classId}\0${e.studentId}`),
    );

    const toCreate: Array<{
      id: string;
      classId: string;
      studentId: string;
    }> = [];
    const pendingPairs = new Set<string>();

    for (const p of pending) {
      const student = studentByEmail.get(p.email);
      if (!student) {
        result.errors.push({
          row: p.row,
          message: 'Student not found in this school',
        });
        continue;
      }

      let cls =
        p.classId && classById.has(p.classId)
          ? classById.get(p.classId)!
          : null;
      if (!cls && p.className) {
        let candidates = classesByLabel.get(p.className) ?? [];
        if (p.groupName) {
          const gIds = groupIdsByName.get(p.groupName);
          if (!gIds?.length) {
            result.errors.push({
              row: p.row,
              message: 'Class not found in this school',
            });
            continue;
          }
          const groupSet = new Set(gIds);
          candidates = candidates.filter(
            (c) => c.groupId != null && groupSet.has(c.groupId),
          );
        }
        cls = candidates[0] ?? null;
      }
      if (!cls) {
        result.errors.push({
          row: p.row,
          message: 'Class not found in this school',
        });
        continue;
      }

      const pairKey = `${cls.id}\0${student.id}`;
      if (enrolledPairs.has(pairKey) || pendingPairs.has(pairKey)) {
        result.skipped++;
        continue;
      }
      pendingPairs.add(pairKey);
      toCreate.push({
        id: newId(),
        classId: cls.id,
        studentId: student.id,
      });
    }

    if (toCreate.length) {
      await this.prisma.orm.Enrollment.createAll(toCreate);
      result.created = toCreate.length;
    }

    await this.audit.log({
      schoolId: actor.schoolId,
      actorId: actor.id,
      action: 'ENROLLMENT_IMPORT',
      entityType: 'Enrollment',
      summary: `Imported enrollments CSV (created ${result.created}, skipped ${result.skipped}, errors ${result.errors.length})`,
      metadata: {
        created: result.created,
        skipped: result.skipped,
        errorCount: result.errors.length,
      },
    });
    return result;
  }

  async linkParent(dto: ParentLinkDto, actor: AuthUser) {
    const [parent, child] = await Promise.all([
      this.prisma.orm.User.where({
        id: dto.parentId,
        schoolId: actor.schoolId,
        role: Role.PARENT,
      })
        .where((u) => u.deletedAt.isNull())
        .first(),
      this.prisma.orm.User.where({
        id: dto.childId,
        schoolId: actor.schoolId,
        role: Role.STUDENT,
      })
        .where((u) => u.deletedAt.isNull())
        .first(),
    ]);
    if (!parent || !child) throw new NotFoundException('Parent or child not found');
    return this.prisma.orm.ParentLink.where({
      parentId: dto.parentId,
      childId: dto.childId,
    }).upsert({
      create: {
        id: newId(),
        parentId: dto.parentId,
        childId: dto.childId,
      },
      update: {},
    });
  }

  async myChildren(actor: AuthUser) {
    if (actor.role !== Role.PARENT) {
      throw new ForbiddenException('Parents only');
    }
    const links = await this.prisma.orm.ParentLink.where({
      parentId: actor.id,
    })
      .include('child', (c) => c.select(...userSafeFields))
      .all();
    return links
      .filter((l) => l.child && !l.child.deletedAt)
      .map((l) => l.child!);
  }
}
