import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { isAdminRole } from '../common/roles';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/decorators';
import {
  CreateGradeDto,
  GradeQueryDto,
  UpdateGradeDto,
} from './dto';
import { teacherOwnsClassOrCourse } from '../common/teacher-access';
import { AuditService } from '../audit/audit.service';
import {
  emptyImportResult,
  parseCsv,
  requireHeaders,
  toCsv,
  type CsvImportResult,
} from '../common/csv';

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

  private async assertTeacherClassAccess(classId: string, actor: AuthUser) {
    const cls = await this.prisma.classRoom.findFirst({
      where: {
        id: classId,
        schoolId: actor.schoolId,
        deletedAt: null,
        ...(actor.role === Role.TEACHER
          ? teacherOwnsClassOrCourse(actor.id)
          : {}),
      },
      include: { courses: { select: { teacherId: true } } },
    });
    if (!cls) throw new ForbiddenException('Class not found');
    if (isAdminRole(actor.role)) return cls;
    if (actor.role !== Role.TEACHER) throw new ForbiddenException();
    return cls;
  }

  async create(dto: CreateGradeDto, actor: AuthUser) {
    await this.assertTeacherClassAccess(dto.classId, actor);

    if (dto.courseId) {
      const course = await this.prisma.course.findFirst({
        where: {
          id: dto.courseId,
          classId: dto.classId,
          deletedAt: null,
          class: { schoolId: actor.schoolId, deletedAt: null },
        },
      });
      if (!course) throw new ForbiddenException('Course not found');
      if (
        actor.role === Role.TEACHER &&
        course.teacherId !== actor.id
      ) {
        throw new ForbiddenException('Not your course');
      }
    }

    const enrolled = await this.prisma.enrollment.findUnique({
      where: {
        classId_studentId: {
          classId: dto.classId,
          studentId: dto.studentId,
        },
      },
    });
    if (!enrolled) throw new ForbiddenException('Student not in class');

    if (dto.semesterId) {
      const semester = await this.prisma.semester.findFirst({
        where: {
          id: dto.semesterId,
          schoolId: actor.schoolId,
          deletedAt: null,
        },
      });
      if (!semester) throw new ForbiddenException('Semester not found');
    }

    const created = await this.prisma.gradeEntry.create({
      data: {
        classId: dto.classId,
        studentId: dto.studentId,
        subject: dto.subject,
        score: dto.score,
        letter: dto.letter,
        courseId: dto.courseId,
        semesterId: dto.semesterId,
        datedAt: dto.datedAt ? new Date(dto.datedAt) : new Date(),
      },
      include: {
        student: {
          select: { id: true, firstName: true, lastName: true },
        },
        class: true,
        course: { select: { id: true, name: true } },
        semester: { select: { id: true, name: true, sortOrder: true } },
      },
    });
    await this.audit.log({
      schoolId: actor.schoolId,
      actorId: actor.id,
      action: 'GRADE_CREATE',
      entityType: 'GradeEntry',
      entityId: created.id,
      summary: `Created grade ${created.subject} for student ${dto.studentId}`,
    });
    return created;
  }

  async update(id: string, dto: UpdateGradeDto, actor: AuthUser) {
    const row = await this.assertCanDelete(id, actor);

    if (dto.courseId) {
      const course = await this.prisma.course.findFirst({
        where: {
          id: dto.courseId,
          classId: row.classId,
          deletedAt: null,
          class: { schoolId: actor.schoolId, deletedAt: null },
        },
      });
      if (!course) throw new ForbiddenException('Course not found');
      if (actor.role === Role.TEACHER && course.teacherId !== actor.id) {
        throw new ForbiddenException('Not your course');
      }
    }

    if (dto.semesterId) {
      const semester = await this.prisma.semester.findFirst({
        where: {
          id: dto.semesterId,
          schoolId: actor.schoolId,
          deletedAt: null,
        },
      });
      if (!semester) throw new ForbiddenException('Semester not found');
    }

    const updated = await this.prisma.gradeEntry.update({
      where: { id },
      data: {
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
      },
      include: {
        student: {
          select: { id: true, firstName: true, lastName: true },
        },
        class: true,
        course: { select: { id: true, name: true } },
        semester: { select: { id: true, name: true, sortOrder: true } },
      },
    });
    await this.audit.log({
      schoolId: actor.schoolId,
      actorId: actor.id,
      action: 'GRADE_UPDATE',
      entityType: 'GradeEntry',
      entityId: updated.id,
      summary: `Updated grade ${updated.subject}`,
    });
    return updated;
  }

  async list(query: GradeQueryDto, actor: AuthUser) {
    let studentId = query.studentId;
    if (actor.role === Role.STUDENT) studentId = actor.id;
    if (actor.role === Role.PARENT) {
      if (!query.childId) throw new ForbiddenException('childId required');
      const link = await this.prisma.parentLink.findUnique({
        where: {
          parentId_childId: { parentId: actor.id, childId: query.childId },
        },
      });
      if (!link) throw new ForbiddenException('Not your child');
      studentId = query.childId;
    }

    if (actor.role === Role.TEACHER && query.classId) {
      await this.assertTeacherClassAccess(query.classId, actor);
    }

    return this.prisma.gradeEntry.findMany({
      where: {
        deletedAt: null,
        ...(studentId ? { studentId } : {}),
        ...(query.classId ? { classId: query.classId } : {}),
        class: {
          schoolId: actor.schoolId,
          deletedAt: null,
          ...(actor.role === Role.TEACHER
            ? teacherOwnsClassOrCourse(actor.id)
            : {}),
        },
      },
      include: {
        student: {
          select: { id: true, firstName: true, lastName: true },
        },
        class: true,
        course: { select: { id: true, name: true } },
        semester: { select: { id: true, name: true, sortOrder: true } },
      },
      orderBy: { datedAt: 'desc' },
      take: 100,
    });
  }

  /** Students with enrollments + grade counts (admin grades list). */
  async listStudents(actor: AuthUser) {
    if (!isAdminRole(actor.role) && actor.role !== Role.TEACHER) {
      throw new ForbiddenException();
    }

    const students = await this.prisma.user.findMany({
      where: {
        schoolId: actor.schoolId,
        role: Role.STUDENT,
        deletedAt: null,
        enrollments: {
          some: {
            class: {
              schoolId: actor.schoolId,
              deletedAt: null,
              ...(actor.role === Role.TEACHER
                ? teacherOwnsClassOrCourse(actor.id)
                : {}),
            },
          },
        },
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        enrollments: {
          where: {
            class: {
              schoolId: actor.schoolId,
              deletedAt: null,
              ...(actor.role === Role.TEACHER
                ? teacherOwnsClassOrCourse(actor.id)
                : {}),
            },
          },
          orderBy: { createdAt: 'asc' },
          select: {
            classId: true,
            class: {
              select: {
                id: true,
                name: true,
                sectionCode: true,
                group: { select: { id: true, name: true } },
              },
            },
          },
        },
        _count: {
          select: {
            gradeEntries: {
              where: {
                deletedAt: null,
                class: {
                  schoolId: actor.schoolId,
                  deletedAt: null,
                  ...(actor.role === Role.TEACHER
                    ? teacherOwnsClassOrCourse(actor.id)
                    : {}),
                },
              },
            },
          },
        },
      },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    });

    return students.map((s) => ({
      id: s.id,
      firstName: s.firstName,
      lastName: s.lastName,
      email: s.email,
      gradeCount: s._count.gradeEntries,
      classes: s.enrollments.map((e) => e.class),
      primaryClass: s.enrollments[0]?.class ?? null,
    }));
  }

  async getStudentSheet(
    studentId: string,
    actor: AuthUser,
    classId?: string,
  ) {
    if (!isAdminRole(actor.role) && actor.role !== Role.TEACHER) {
      throw new ForbiddenException();
    }

    const student = await this.prisma.user.findFirst({
      where: {
        id: studentId,
        schoolId: actor.schoolId,
        role: Role.STUDENT,
        deletedAt: null,
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
      },
    });
    if (!student) throw new NotFoundException('Student not found');

    const enrollments = await this.prisma.enrollment.findMany({
      where: {
        studentId,
        class: {
          schoolId: actor.schoolId,
          deletedAt: null,
          ...(actor.role === Role.TEACHER
            ? teacherOwnsClassOrCourse(actor.id)
            : {}),
        },
      },
      orderBy: { createdAt: 'asc' },
      select: {
        class: {
          select: {
            id: true,
            name: true,
            sectionCode: true,
            group: { select: { id: true, name: true } },
          },
        },
      },
    });

    const classes = enrollments.map((e) => e.class);
    if (!classes.length) {
      throw new NotFoundException('Student has no active class enrollment');
    }

    const selected =
      (classId && classes.find((c) => c.id === classId)) || classes[0];

    const [courses, semesters, grades] = await Promise.all([
      this.prisma.course.findMany({
        where: {
          classId: selected.id,
          deletedAt: null,
        },
        select: {
          id: true,
          name: true,
          teacher: {
            select: { id: true, firstName: true, lastName: true },
          },
        },
        orderBy: { name: 'asc' },
      }),
      this.prisma.semester.findMany({
        where: { schoolId: actor.schoolId, deletedAt: null },
        select: { id: true, name: true, sortOrder: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.gradeEntry.findMany({
        where: {
          studentId,
          classId: selected.id,
          deletedAt: null,
        },
        select: {
          id: true,
          courseId: true,
          semesterId: true,
          subject: true,
          score: true,
          letter: true,
          datedAt: true,
        },
        orderBy: { datedAt: 'desc' },
      }),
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
    const row = await this.prisma.gradeEntry.findFirst({
      where: {
        id,
        deletedAt: null,
        class: { schoolId: actor.schoolId, deletedAt: null },
      },
    });
    if (!row) throw new NotFoundException('Grade not found');
    await this.assertTeacherClassAccess(row.classId, actor);
    return row;
  }

  async getOne(id: string, actor: AuthUser) {
    const row = await this.prisma.gradeEntry.findFirst({
      where: {
        id,
        deletedAt: null,
        class: { schoolId: actor.schoolId, deletedAt: null },
      },
      include: {
        student: {
          select: { id: true, firstName: true, lastName: true },
        },
        class: true,
        course: { select: { id: true, name: true } },
        semester: { select: { id: true, name: true, sortOrder: true } },
      },
    });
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
    await this.prisma.gradeEntry.update({
      where: { id },
      data: { deletedAt: new Date() },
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
    const where =
      isAdminRole(actor.role)
        ? {
            id: { in: ids },
            deletedAt: null,
            class: { schoolId: actor.schoolId },
          }
        : {
            id: { in: ids },
            deletedAt: null,
            class: {
              schoolId: actor.schoolId,
              ...teacherOwnsClassOrCourse(actor.id),
            },
          };
    const result = await this.prisma.gradeEntry.updateMany({
      where,
      data: { deletedAt: new Date() },
    });
    await this.audit.log({
      schoolId: actor.schoolId,
      actorId: actor.id,
      action: 'GRADE_BULK_DELETE',
      entityType: 'GradeEntry',
      summary: `Deleted ${result.count} grades`,
      metadata: { count: result.count },
    });
    return { ok: true, count: result.count };
  }

  async exportCsv(actor: AuthUser): Promise<string> {
    if (!isAdminRole(actor.role)) throw new ForbiddenException();
    const rows = await this.prisma.gradeEntry.findMany({
      where: {
        deletedAt: null,
        class: { schoolId: actor.schoolId, deletedAt: null },
      },
      include: {
        student: { select: { email: true, firstName: true, lastName: true } },
        class: {
          select: {
            id: true,
            name: true,
            sectionCode: true,
            group: { select: { name: true } },
          },
        },
        course: { select: { name: true } },
        semester: { select: { name: true } },
      },
      orderBy: [{ datedAt: 'desc' }],
    });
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
        r.student.email,
        r.class.id,
        r.class.sectionCode || r.class.name,
        r.class.group?.name ?? '',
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
      }

      try {
        const student = await this.prisma.user.findFirst({
          where: {
            email,
            schoolId: actor.schoolId,
            role: Role.STUDENT,
            deletedAt: null,
          },
        });
        if (!student) {
          result.errors.push({
            row: rowNum,
            message: 'Student not found in this school',
          });
          continue;
        }

        let cls = classId
          ? await this.prisma.classRoom.findFirst({
              where: {
                id: classId,
                schoolId: actor.schoolId,
                deletedAt: null,
              },
            })
          : null;
        if (!cls && className) {
          cls = await this.prisma.classRoom.findFirst({
            where: {
              schoolId: actor.schoolId,
              deletedAt: null,
              OR: [{ name: className }, { sectionCode: className }],
              ...(groupName
                ? { group: { name: groupName, schoolId: actor.schoolId } }
                : {}),
            },
          });
        }
        if (!cls) {
          result.errors.push({
            row: rowNum,
            message: 'Class not found in this school',
          });
          continue;
        }

        const enrolled = await this.prisma.enrollment.findUnique({
          where: {
            classId_studentId: { classId: cls.id, studentId: student.id },
          },
        });
        if (!enrolled) {
          result.errors.push({
            row: rowNum,
            message: 'Student is not enrolled in that class',
          });
          continue;
        }

        let courseId: string | undefined;
        if (courseName) {
          const course = await this.prisma.course.findFirst({
            where: {
              name: courseName,
              classId: cls.id,
              deletedAt: null,
            },
          });
          if (!course) {
            result.errors.push({
              row: rowNum,
              message: `Course "${courseName}" not found in class`,
            });
            continue;
          }
          courseId = course.id;
        }

        let semesterId: string | undefined;
        if (semesterName) {
          const semester = await this.prisma.semester.findFirst({
            where: {
              name: semesterName,
              schoolId: actor.schoolId,
              deletedAt: null,
            },
          });
          if (!semester) {
            result.errors.push({
              row: rowNum,
              message: `Semester "${semesterName}" not found`,
            });
            continue;
          }
          semesterId = semester.id;
        }

        await this.prisma.gradeEntry.create({
          data: {
            classId: cls.id,
            studentId: student.id,
            subject,
            score,
            letter,
            courseId,
            semesterId,
            datedAt: datedAt ? new Date(datedAt) : new Date(),
          },
        });
        result.created++;
      } catch (e) {
        result.errors.push({
          row: rowNum,
          message: e instanceof Error ? e.message : 'Failed to import row',
        });
      }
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
