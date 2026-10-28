import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '../prisma/enums.js';
import { isAdminRole } from '../common/roles.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { newId } from '../prisma/ids.js';
import { AuthUser } from '../common/decorators.js';
import {
  CreateGradeDto,
  GradeQueryDto,
  ListGradeStudentsQueryDto,
  UpdateGradeDto,
} from './dto.js';
import {
  teacherOwnsClassRoom,
} from '../common/teacher-access.js';
import {
  classIdsForSchool,
  classIdsOwnedByTeacher,
} from '../prisma/query-helpers.js';
import { AuditService } from '../audit/audit.service.js';
import {
  emptyImportResult,
  parseCsv,
  requireHeaders,
  toCsv,
  type CsvImportResult,
} from '../common/csv.js';
import { or } from '@prisma/orm-sqlite/orm-client';

type GradeRow = {
  id: string;
  courseId: string | null;
  semesterId: string | null;
  subject: string;
  score: number | null;
  letter: string | null;
  datedAt: Date;
};

@Injectable()
export class GradesService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  private async schoolClassIds(schoolId: string) {
    const ids = await classIdsForSchool(this.prisma, schoolId);
    return ids.length ? ids : ['__none__'];
  }

  private async teacherClassIds(actor: AuthUser) {
    const ids = await classIdsOwnedByTeacher(
      this.prisma,
      actor.id,
      actor.schoolId,
    );
    return ids.length ? ids : ['__none__'];
  }

  private async assertTeacherClassAccess(classId: string, actor: AuthUser) {
    let q = this.prisma.orm.ClassRoom.where({
      id: classId,
      schoolId: actor.schoolId,
    }).where((r) => r.deletedAt.isNull());
    if (actor.role === Role.TEACHER) {
      q = q.where(teacherOwnsClassRoom(actor.id));
    }
    const cls = await q
      .include('courses', (c) => c.select('teacherId'))
      .first();
    if (!cls) throw new ForbiddenException('Class not found');
    if (isAdminRole(actor.role)) return cls;
    if (actor.role !== Role.TEACHER) throw new ForbiddenException();
    return cls;
  }

  async create(dto: CreateGradeDto, actor: AuthUser) {
    await this.assertTeacherClassAccess(dto.classId, actor);

    if (dto.courseId) {
      const schoolClassIds = await this.schoolClassIds(actor.schoolId);
      const course = await this.prisma.orm.Course.where({
        id: dto.courseId,
        classId: dto.classId,
      })
        .where((c) => c.deletedAt.isNull())
        .where((c) => c.classId.in(schoolClassIds))
        .first();
      if (!course) throw new ForbiddenException('Course not found');
      if (actor.role === Role.TEACHER && course.teacherId !== actor.id) {
        throw new ForbiddenException('Not your course');
      }
    }

    const student = await this.prisma.orm.User.where({
      id: dto.studentId,
      schoolId: actor.schoolId,
      role: Role.STUDENT,
    })
      .where((u) => u.deletedAt.isNull())
      .select('id')
      .first();
    if (!student) throw new ForbiddenException('Student not found');

    const enrolled = await this.prisma.orm.Enrollment.where({
      classId: dto.classId,
      studentId: dto.studentId,
    }).first();
    if (!enrolled) throw new ForbiddenException('Student not in class');

    if (dto.semesterId) {
      const semester = await this.prisma.orm.Semester.where({
        id: dto.semesterId,
        schoolId: actor.schoolId,
      })
        .where((s) => s.deletedAt.isNull())
        .first();
      if (!semester) throw new ForbiddenException('Semester not found');
    }

    const createdId = newId();
    await this.prisma.orm.GradeEntry.create({
      id: createdId,
      classId: dto.classId,
      studentId: dto.studentId,
      subject: dto.subject,
      score: dto.score ?? null,
      letter: dto.letter ?? null,
      courseId: dto.courseId ?? null,
      semesterId: dto.semesterId ?? null,
      datedAt: dto.datedAt ? new Date(dto.datedAt) : new Date(),
    });
    const created = await this.prisma.orm.GradeEntry.where({ id: createdId })
      .include('student', (s) => s.select('id', 'firstName', 'lastName'))
      .include('class')
      .include('course', (c) => c.select('id', 'name'))
      .include('semester', (s) => s.select('id', 'name', 'sortOrder'))
      .first();
    await this.audit.log({
      schoolId: actor.schoolId,
      actorId: actor.id,
      action: 'GRADE_CREATE',
      entityType: 'GradeEntry',
      entityId: created!.id,
      summary: `Created grade ${created!.subject} for student ${dto.studentId}`,
    });
    return created;
  }

  async update(id: string, dto: UpdateGradeDto, actor: AuthUser) {
    const row = await this.assertCanDelete(id, actor);

    if (dto.courseId) {
      const schoolClassIds = await this.schoolClassIds(actor.schoolId);
      const course = await this.prisma.orm.Course.where({
        id: dto.courseId,
        classId: row.classId,
      })
        .where((c) => c.deletedAt.isNull())
        .where((c) => c.classId.in(schoolClassIds))
        .first();
      if (!course) throw new ForbiddenException('Course not found');
      if (actor.role === Role.TEACHER && course.teacherId !== actor.id) {
        throw new ForbiddenException('Not your course');
      }
    }

    if (dto.semesterId) {
      const semester = await this.prisma.orm.Semester.where({
        id: dto.semesterId,
        schoolId: actor.schoolId,
      })
        .where((s) => s.deletedAt.isNull())
        .first();
      if (!semester) throw new ForbiddenException('Semester not found');
    }

    await this.prisma.orm.GradeEntry.where({ id }).update({
      ...(dto.subject !== undefined ? { subject: dto.subject } : {}),
      ...(dto.score !== undefined ? { score: dto.score } : {}),
      ...(dto.letter !== undefined ? { letter: dto.letter } : {}),
      ...(dto.courseId !== undefined ? { courseId: dto.courseId } : {}),
      ...(dto.semesterId !== undefined
        ? { semesterId: dto.semesterId }
        : {}),
      ...(dto.datedAt !== undefined
        ? { datedAt: new Date(dto.datedAt) }
        : {}),
    });
    const updated = await this.prisma.orm.GradeEntry.where({ id })
      .include('student', (s) => s.select('id', 'firstName', 'lastName'))
      .include('class')
      .include('course', (c) => c.select('id', 'name'))
      .include('semester', (s) => s.select('id', 'name', 'sortOrder'))
      .first();
    await this.audit.log({
      schoolId: actor.schoolId,
      actorId: actor.id,
      action: 'GRADE_UPDATE',
      entityType: 'GradeEntry',
      entityId: updated!.id,
      summary: `Updated grade ${updated!.subject}`,
    });
    return updated;
  }

  async list(query: GradeQueryDto, actor: AuthUser) {
    const limit = Math.min(Math.max(query.limit ?? 50, 1), 100);
    const offset = Math.max(query.offset ?? 0, 0);
    let studentId = query.studentId;
    if (actor.role === Role.STUDENT) studentId = actor.id;
    if (actor.role === Role.PARENT) {
      if (!query.childId) throw new ForbiddenException('childId required');
      const link = await this.prisma.orm.ParentLink.where({
        parentId: actor.id,
        childId: query.childId,
      }).first();
      if (!link) throw new ForbiddenException('Not your child');
      studentId = query.childId;
    }

    if (actor.role === Role.TEACHER && query.classId) {
      await this.assertTeacherClassAccess(query.classId, actor);
    }

    const schoolClassIds = await this.schoolClassIds(actor.schoolId);
    let q = this.prisma.orm.GradeEntry.where((g) => g.deletedAt.isNull())
      .where((g) => g.classId.in(schoolClassIds));
    if (studentId) q = q.where({ studentId });
    if (query.classId) q = q.where({ classId: query.classId });
    const teacherClassIds = await this.teacherClassIds(actor);
    if (actor.role === Role.TEACHER) {
      q = q.where((row) => row.classId.in(teacherClassIds));
    }
    const search = query.q?.trim();
    if (search) {
      const like = `%${search}%`;
      q = q.where((g) => or(g.subject.like(like), g.letter.like(like)));
    }

    const listQ = q
      .include('student', (s) => s.select('id', 'firstName', 'lastName'))
      .include('class')
      .include('course', (c) => c.select('id', 'name'))
      .include('semester', (s) => s.select('id', 'name', 'sortOrder'))
      .orderBy((g) => g.datedAt.desc());
    const [countRow, grades] = await Promise.all([
      q.aggregate((a) => ({ n: a.count() })),
      listQ.limit(limit).offset(offset).all(),
    ]);
    const total = countRow.n;
    return {
      grades,
      total,
      hasMore: offset + grades.length < total,
      limit,
      offset,
    };
  }

  /** Students with enrollments + grade counts (admin grades list). */
  async listStudents(query: ListGradeStudentsQueryDto, actor: AuthUser) {
    if (!isAdminRole(actor.role) && actor.role !== Role.TEACHER) {
      throw new ForbiddenException();
    }

    const schoolClassIds = await this.schoolClassIds(actor.schoolId);
    const scopeIds =
      actor.role === Role.TEACHER
        ? await this.teacherClassIds(actor)
        : schoolClassIds;

    const limit = Math.min(Math.max(query.limit ?? 50, 1), 100);
    const offset = Math.max(query.offset ?? 0, 0);
    const desc = query.dir === 'desc';
    const sort = query.sort ?? 'name';

    let base = this.prisma.orm.User.where({
      schoolId: actor.schoolId,
      role: Role.STUDENT,
    })
      .where((u) => u.deletedAt.isNull())
      .where((u) => u.enrollments.some((e) => e.classId.in(scopeIds)));

    const q = query.q?.trim();
    if (q) {
      const like = `%${q}%`;
      base = base.where((u) =>
        or(u.firstName.like(like), u.lastName.like(like), u.email.like(like)),
      );
    }

    let listQ = base
      .select('id', 'firstName', 'lastName', 'email')
      .include('enrollments', (en) =>
        en
          .where((e) => e.classId.in(scopeIds))
          .orderBy((e) => e.createdAt.asc())
          .include('class', (cl) =>
            cl
              .select('id', 'name', 'sectionCode')
              .include('group', (g) => g.select('id', 'name')),
          ),
      )
      .include('gradeEntries', (ge) =>
        ge
          .where((g) => g.deletedAt.isNull())
          .where((g) => g.classId.in(scopeIds))
          .count(),
      );

    if (sort === 'email') {
      listQ = listQ.orderBy((u) => (desc ? u.email.desc() : u.email.asc()));
    } else {
      listQ = listQ.orderBy([
        (u) => (desc ? u.lastName.desc() : u.lastName.asc()),
        (u) => u.firstName.asc(),
      ]);
    }

    const [countRow, students] = await Promise.all([
      base.aggregate((a) => ({ n: a.count() })),
      listQ.limit(limit).offset(offset).all(),
    ]);

    const mapped = students.map((s) => ({
      id: s.id,
      firstName: s.firstName,
      lastName: s.lastName,
      email: s.email,
      gradeCount: s.gradeEntries,
      classes: s.enrollments.map((e) => e.class).filter(Boolean),
      primaryClass: s.enrollments[0]?.class ?? null,
    }));
    const total = countRow.n;
    return {
      students: mapped,
      total,
      hasMore: offset + mapped.length < total,
      limit,
      offset,
    };
  }

  async getStudentSheet(
    studentId: string,
    actor: AuthUser,
    classId?: string,
  ) {
    if (!isAdminRole(actor.role) && actor.role !== Role.TEACHER) {
      throw new ForbiddenException();
    }

    const student = await this.prisma.orm.User.where({
      id: studentId,
      schoolId: actor.schoolId,
      role: Role.STUDENT,
    })
      .where((u) => u.deletedAt.isNull())
      .select('id', 'firstName', 'lastName', 'email')
      .first();
    if (!student) throw new NotFoundException('Student not found');

    const schoolClassIds = await this.schoolClassIds(actor.schoolId);
    const scopeIds =
      actor.role === Role.TEACHER
        ? await this.teacherClassIds(actor)
        : schoolClassIds;

    let eq = this.prisma.orm.Enrollment.where({ studentId }).where((e) =>
      e.classId.in(scopeIds),
    );
    const enrollments = await eq
      .orderBy((e) => e.createdAt.asc())
      .include('class', (cl) =>
        cl
          .select('id', 'name', 'sectionCode')
          .include('group', (g) => g.select('id', 'name')),
      )
      .all();

    const classes = enrollments
      .map((e) => e.class)
      .filter((c): c is NonNullable<typeof c> => !!c);
    if (!classes.length) {
      throw new NotFoundException('Student has no active class enrollment');
    }

    const selected =
      (classId && classes.find((c) => c.id === classId)) || classes[0];
    if (!selected) {
      throw new NotFoundException('Student has no active class enrollment');
    }

    const [courses, semesters, grades] = await Promise.all([
      this.prisma.orm.Course.where({ classId: selected.id })
        .where((c) => c.deletedAt.isNull())
        .select('id', 'name')
        .include('teacher', (t) => t.select('id', 'firstName', 'lastName'))
        .orderBy((c) => c.name.asc())
        .all(),
      this.prisma.orm.Semester.where({ schoolId: actor.schoolId })
        .where((s) => s.deletedAt.isNull())
        .select('id', 'name', 'sortOrder')
        .orderBy([(s) => s.sortOrder.asc(), (s) => s.name.asc()])
        .all(),
      this.prisma.orm.GradeEntry.where({
        studentId,
        classId: selected.id,
      })
        .where((g) => g.deletedAt.isNull())
        .select(
          'id',
          'courseId',
          'semesterId',
          'subject',
          'score',
          'letter',
          'datedAt',
        )
        .orderBy((g) => g.datedAt.desc())
        .all(),
    ]);

    const cells = this.buildSheetCells(courses, semesters, grades);
    const totals = this.computeTotals(courses, semesters, cells);

    return {
      student,
      class: selected,
      classes,
      courses,
      semesters,
      cells,
      totals,
    };
  }

  private buildSheetCells(
    courses: { id: string; name: string }[],
    semesters: { id: string }[],
    grades: GradeRow[],
  ) {
    const used = new Set<string>();
    const cells: {
      courseId: string;
      semesterId: string;
      grade: {
        id: string;
        score: number | null;
        letter: string | null;
        subject: string;
        datedAt: string;
      } | null;
    }[] = [];

    for (const course of courses) {
      for (const semester of semesters) {
        const match = this.findCellGrade(course, semester.id, grades, used);
        cells.push({
          courseId: course.id,
          semesterId: semester.id,
          grade: match
            ? {
                id: match.id,
                score: match.score,
                letter: match.letter,
                subject: match.subject,
                datedAt: match.datedAt.toISOString(),
              }
            : null,
        });
      }
    }

    return cells;
  }

  private findCellGrade(
    course: { id: string; name: string },
    semesterId: string,
    grades: GradeRow[],
    used: Set<string>,
  ): GradeRow | null {
    const byCourse = grades.find(
      (g) =>
        !used.has(g.id) &&
        g.courseId === course.id &&
        g.semesterId === semesterId,
    );
    if (byCourse) {
      used.add(byCourse.id);
      return byCourse;
    }

    const courseName = course.name.trim().toLowerCase();
    const bySubject = grades.find(
      (g) =>
        !used.has(g.id) &&
        !g.courseId &&
        g.semesterId === semesterId &&
        g.subject.trim().toLowerCase() === courseName,
    );
    if (bySubject) {
      used.add(bySubject.id);
      return bySubject;
    }

    return null;
  }

  /** Averages of numeric scores per semester column + overall. */
  private computeTotals(
    courses: { id: string }[],
    semesters: { id: string }[],
    cells: {
      courseId: string;
      semesterId: string;
      grade: { score: number | null } | null;
    }[],
  ) {
    const bySemester: {
      semesterId: string;
      average: number | null;
      count: number;
    }[] = [];
    const allScores: number[] = [];

    for (const semester of semesters) {
      const scores: number[] = [];
      for (const course of courses) {
        const cell = cells.find(
          (c) =>
            c.courseId === course.id && c.semesterId === semester.id,
        );
        if (cell?.grade?.score != null && !Number.isNaN(cell.grade.score)) {
          scores.push(cell.grade.score);
          allScores.push(cell.grade.score);
        }
      }
      bySemester.push({
        semesterId: semester.id,
        average:
          scores.length > 0
            ? Math.round(
                (scores.reduce((a, b) => a + b, 0) / scores.length) * 100,
              ) / 100
            : null,
        count: scores.length,
      });
    }

    return {
      bySemester,
      overall:
        allScores.length > 0
          ? Math.round(
              (allScores.reduce((a, b) => a + b, 0) / allScores.length) *
                100,
            ) / 100
          : null,
      overallCount: allScores.length,
    };
  }

  private async assertCanDelete(id: string, actor: AuthUser) {
    const schoolClassIds = await this.schoolClassIds(actor.schoolId);
    const row = await this.prisma.orm.GradeEntry.where({ id })
      .where((g) => g.deletedAt.isNull())
      .where((g) => g.classId.in(schoolClassIds))
      .first();
    if (!row) throw new NotFoundException('Grade not found');
    await this.assertTeacherClassAccess(row.classId, actor);
    return row;
  }

  async getOne(id: string, actor: AuthUser) {
    const schoolClassIds = await this.schoolClassIds(actor.schoolId);
    const row = await this.prisma.orm.GradeEntry.where({ id })
      .where((g) => g.deletedAt.isNull())
      .where((g) => g.classId.in(schoolClassIds))
      .include('student', (s) => s.select('id', 'firstName', 'lastName'))
      .include('class')
      .include('course', (c) => c.select('id', 'name'))
      .include('semester', (s) => s.select('id', 'name', 'sortOrder'))
      .first();
    if (!row) throw new NotFoundException('Grade not found');
    if (actor.role === Role.TEACHER) {
      await this.assertTeacherClassAccess(row.classId, actor);
    } else if (!isAdminRole(actor.role)) {
      throw new ForbiddenException();
    }
    return row;
  }

  async remove(id: string, actor: AuthUser) {
    await this.assertCanDelete(id, actor);
    await this.prisma.orm.GradeEntry.where({ id }).update({
      deletedAt: new Date(),
    });
    await this.audit.log({
      schoolId: actor.schoolId,
      actorId: actor.id,
      action: 'GRADE_DELETE',
      entityType: 'GradeEntry',
      entityId: id,
      summary: `Deleted grade ${id}`,
    });
    return { ok: true };
  }

  async bulkRemove(ids: string[], actor: AuthUser) {
    if (!isAdminRole(actor.role) && actor.role !== Role.TEACHER) {
      throw new ForbiddenException();
    }
    const schoolClassIds = await this.schoolClassIds(actor.schoolId);
    let q = this.prisma.orm.GradeEntry.where((g) => g.id.in(ids))
      .where((g) => g.deletedAt.isNull())
      .where((g) => g.classId.in(schoolClassIds));
    const teacherClassIds = await this.teacherClassIds(actor);
    if (!isAdminRole(actor.role)) {
      q = q.where((row) => row.classId.in(teacherClassIds));
    }
    const count = await q.updateAndCount({ deletedAt: new Date() });
    await this.audit.log({
      schoolId: actor.schoolId,
      actorId: actor.id,
      action: 'GRADE_BULK_DELETE',
      entityType: 'GradeEntry',
      summary: `Deleted ${count} grades`,
      metadata: { count },
    });
    return { ok: true, count };
  }

  async exportCsv(actor: AuthUser): Promise<string> {
    if (!isAdminRole(actor.role)) throw new ForbiddenException();
    const schoolClassIds = await this.schoolClassIds(actor.schoolId);
    const rows = await this.prisma.orm.GradeEntry.where((g) =>
      g.deletedAt.isNull(),
    )
      .where((g) => g.classId.in(schoolClassIds))
      .include('student', (s) =>
        s.select('email', 'firstName', 'lastName'),
      )
      .include('class', (c) =>
        c
          .select('id', 'name', 'sectionCode')
          .include('group', (g) => g.select('name')),
      )
      .include('course', (c) => c.select('name'))
      .include('semester', (s) => s.select('name'))
      .orderBy((g) => g.datedAt.desc())
      .all();
    const csv = toCsv(
      [
        'studentEmail',
        'classId',
        'className',
        'groupName',
        'subject',
        'score',
        'letter',
        'courseName',
        'semesterName',
        'datedAt',
      ],
      rows.map((r) => [
        r.student?.email ?? '',
        r.class?.id ?? '',
        r.class ? r.class.sectionCode || r.class.name : '',
        r.class?.group?.name ?? '',
        r.subject,
        r.score ?? '',
        r.letter ?? '',
        r.course?.name ?? '',
        r.semester?.name ?? '',
        r.datedAt.toISOString().slice(0, 10),
      ]),
    );
    await this.audit.log({
      schoolId: actor.schoolId,
      actorId: actor.id,
      action: 'GRADE_EXPORT',
      entityType: 'GradeEntry',
      summary: `Exported ${rows.length} grades to CSV`,
      metadata: { count: rows.length },
    });
    return csv;
  }

  async importCsv(buffer: Buffer, actor: AuthUser): Promise<CsvImportResult> {
    if (!isAdminRole(actor.role)) throw new ForbiddenException();
    let parsed: ReturnType<typeof parseCsv>;
    try {
      parsed = parseCsv(buffer.toString('utf8'));
      requireHeaders(parsed.headers, ['studentEmail', 'subject']);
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
      subject: string;
      classId: string;
      className: string;
      groupName: string;
      score: number | undefined;
      letter: string | undefined;
      courseName: string;
      semesterName: string;
      datedAt: string;
    };
    const pending: Pending[] = [];

    let rowNum = 1;
    for (const row of parsed.rows) {
      rowNum++;
      const email = (row.studentEmail || '').toLowerCase().trim();
      const subject = (row.subject || '').trim();
      const classId = (row.classId || '').trim();
      const className = (row.className || '').trim();
      const groupName = (row.groupName || '').trim();
      const scoreRaw = (row.score || '').trim();
      const letter = (row.letter || '').trim() || undefined;
      const courseName = (row.courseName || '').trim();
      const semesterName = (row.semesterName || '').trim();
      const datedAt = (row.datedAt || '').trim();

      if (!email || !subject) {
        result.errors.push({
          row: rowNum,
          message: 'studentEmail and subject are required',
        });
        continue;
      }

      let score: number | undefined;
      if (scoreRaw) {
        score = Number(scoreRaw);
        if (Number.isNaN(score)) {
          result.errors.push({ row: rowNum, message: 'score must be a number' });
          continue;
        }
        if (score < 0 || score > 100) {
          result.errors.push({
            row: rowNum,
            message: 'score must be between 0 and 100',
          });
          continue;
        }
      }

      if (datedAt && Number.isNaN(new Date(datedAt).getTime())) {
        result.errors.push({
          row: rowNum,
          message: 'datedAt must be a valid date',
        });
        continue;
      }

      pending.push({
        row: rowNum,
        email,
        subject,
        classId,
        className,
        groupName,
        score,
        letter,
        courseName,
        semesterName,
        datedAt,
      });
    }

    if (!pending.length) {
      await this.audit.log({
        schoolId: actor.schoolId,
        actorId: actor.id,
        action: 'GRADE_IMPORT',
        entityType: 'GradeEntry',
        summary: `Imported grades CSV (created 0, errors ${result.errors.length})`,
        metadata: { created: 0, errorCount: result.errors.length },
      });
      return result;
    }

    // Prefetch lookup maps once instead of per-row queries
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

    const classIds = classes.map((c) => c.id);
    const courses =
      classIds.length === 0
        ? []
        : await this.prisma.orm.Course.where((c) => c.classId.in(classIds))
            .where((c) => c.deletedAt.isNull())
            .select('id', 'name', 'classId')
            .all();
    const courseByClassAndName = new Map(
      courses.map((c) => [`${c.classId}\0${c.name}`, c.id]),
    );

    const semesterNames = [
      ...new Set(pending.map((p) => p.semesterName).filter(Boolean)),
    ];
    const semesters =
      semesterNames.length === 0
        ? []
        : await this.prisma.orm.Semester.where({
            schoolId: actor.schoolId,
          })
            .where((s) => s.deletedAt.isNull())
            .where((s) => s.name.in(semesterNames))
            .select('id', 'name')
            .all();
    const semesterByName = new Map(semesters.map((s) => [s.name, s.id]));

    const studentIds = students.map((s) => s.id);
    const enrollments =
      studentIds.length === 0 || classIds.length === 0
        ? []
        : await this.prisma.orm.Enrollment.where((e) =>
            e.studentId.in(studentIds),
          )
            .where((e) => e.classId.in(classIds))
            .select('classId', 'studentId')
            .all();
    const enrolledPairs = new Set(
      enrollments.map((e) => `${e.classId}\0${e.studentId}`),
    );

    const toCreate: Array<{
      id: string;
      classId: string;
      studentId: string;
      subject: string;
      score: number | null;
      letter: string | null;
      courseId: string | null;
      semesterId: string | null;
      datedAt: Date;
    }> = [];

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
          const groupIds = groupIdsByName.get(p.groupName);
          if (!groupIds?.length) {
            result.errors.push({
              row: p.row,
              message: 'Class not found in this school',
            });
            continue;
          }
          const groupSet = new Set(groupIds);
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

      if (!enrolledPairs.has(`${cls.id}\0${student.id}`)) {
        result.errors.push({
          row: p.row,
          message: 'Student is not enrolled in that class',
        });
        continue;
      }

      let courseId: string | null = null;
      if (p.courseName) {
        const id = courseByClassAndName.get(`${cls.id}\0${p.courseName}`);
        if (!id) {
          result.errors.push({
            row: p.row,
            message: `Course "${p.courseName}" not found in class`,
          });
          continue;
        }
        courseId = id;
      }

      let semesterId: string | null = null;
      if (p.semesterName) {
        const id = semesterByName.get(p.semesterName);
        if (!id) {
          result.errors.push({
            row: p.row,
            message: `Semester "${p.semesterName}" not found`,
          });
          continue;
        }
        semesterId = id;
      }

      toCreate.push({
        id: newId(),
        classId: cls.id,
        studentId: student.id,
        subject: p.subject,
        score: p.score ?? null,
        letter: p.letter ?? null,
        courseId,
        semesterId,
        datedAt: p.datedAt ? new Date(p.datedAt) : new Date(),
      });
    }

    if (toCreate.length) {
      await this.prisma.orm.GradeEntry.createAll(toCreate);
      result.created = toCreate.length;
    }

    await this.audit.log({
      schoolId: actor.schoolId,
      actorId: actor.id,
      action: 'GRADE_IMPORT',
      entityType: 'GradeEntry',
      summary: `Imported grades CSV (created ${result.created}, errors ${result.errors.length})`,
      metadata: {
        created: result.created,
        errorCount: result.errors.length,
      },
    });
    return result;
  }
}
