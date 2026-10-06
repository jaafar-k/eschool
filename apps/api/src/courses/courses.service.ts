import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { or } from '@prisma/orm-sqlite/orm-client';
import { Role } from '../prisma/enums.js';
import { isAdminRole } from '../common/roles.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { newId } from '../prisma/ids.js';
import { AuthUser } from '../common/decorators.js';
import { teacherOwnsClassRoom, assertSchoolTeacher } from '../common/teacher-access.js';
import {
  classIdsForSchool,
  classIdsOwnedByTeacher,
} from '../prisma/query-helpers.js';
import { fromIntBool } from '../prisma/dates.js';
import {
  CourseQueryDto,
  CreateChapterDto,
  CreateCourseDto,
  CreateLessonDto,
  UpdateChapterDto,
  UpdateCourseDto,
  UpdateLessonDto,
} from './dto.js';

@Injectable()
export class CoursesService {
  constructor(private prisma: PrismaService) {}

  private async resolveStudentId(actor: AuthUser, childId?: string) {
    if (actor.role === Role.STUDENT) return actor.id;
    if (actor.role === Role.PARENT) {
      if (!childId) throw new ForbiddenException('childId required');
      const link = await this.prisma.orm.ParentLink.where({
        parentId: actor.id,
        childId,
      }).first();
      if (!link) throw new ForbiddenException('Not your child');
      return childId;
    }
    return null;
  }

  private async classIdsForStudent(studentId: string) {
    const enrollments = await this.prisma.orm.Enrollment.where({
      studentId,
    })
      .select('classId')
      .all();
    return enrollments.map((e) => e.classId);
  }

  private async schoolClassIds(schoolId: string) {
    return classIdsForSchool(this.prisma, schoolId);
  }

  async list(query: CourseQueryDto, actor: AuthUser) {
    let studentScopedIds: string[] | null = null;
    if (actor.role === Role.STUDENT || actor.role === Role.PARENT) {
      const studentId = await this.resolveStudentId(actor, query.childId);
      const classIds = await this.classIdsForStudent(studentId!);
      studentScopedIds = classIds.length ? classIds : ['__none__'];
    }

    let q = this.prisma.orm.Course.where((c) => c.deletedAt.isNull());

    if (studentScopedIds) {
      const ids = studentScopedIds;
      q = q.where((c) => c.classId.in(ids));
    } else if (actor.role === Role.TEACHER) {
      const owned = await classIdsOwnedByTeacher(
        this.prisma,
        actor.id,
        actor.schoolId,
      );
      q = q.where((c) =>
        or(
          c.teacherId.eq(actor.id),
          c.classId.in(owned.length ? owned : ['__none__']),
        ),
      );
    } else {
      const ids = await this.schoolClassIds(actor.schoolId);
      q = q.where((c) => c.classId.in(ids.length ? ids : ['__none__']));
    }

    const courses = await q
      .include('teacher', (t) => t.select('id', 'firstName', 'lastName'))
      .include('class', (cl) =>
        cl
          .select('id', 'name', 'sectionCode')
          .include('group', (g) => g.select('id', 'name')),
      )
      .include('chapters', (ch) => ch.count())
      .orderBy([(c) => c.name.asc(), (c) => c.class.name.asc()])
      .all();

    const mapped = courses.map(({ chapters, ...rest }) => ({
      ...rest,
      _count: { chapters },
    }));

    if (actor.role !== Role.STUDENT && actor.role !== Role.PARENT) {
      return mapped;
    }

    const studentId = await this.resolveStudentId(actor, query.childId);
    const classIds = [...new Set(mapped.map((c) => c.classId))];
    const today = new Date(
      Date.UTC(
        new Date().getUTCFullYear(),
        new Date().getUTCMonth(),
        new Date().getUTCDate(),
      ),
    );
    const assignments = classIds.length
      ? await this.prisma.orm.Assignment.where((a) => a.classId.in(classIds))
          .where((a) => a.deletedAt.isNull())
          .where((a) => a.dueAt.gte(today))
          .include('completions', (c) =>
            c.where({ studentId: studentId! }).select('done'),
          )
          .all()
      : [];

    return mapped.map((c) => {
      const unfinished = assignments.filter(
        (a) =>
          a.classId === c.classId &&
          a.subject === c.name &&
          !(fromIntBool(a.completions[0]?.done) ?? false),
      );
      return {
        ...c,
        unfinishedCount: unfinished.length,
        unfinishedAssignments: unfinished.map((a) => ({
          id: a.id,
          title: a.title,
          type: a.type,
          subject: a.subject,
          dueAt: a.dueAt,
          done: false,
        })),
      };
    });
  }

  async getOne(id: string, actor: AuthUser, childId?: string) {
    const schoolIds = await this.schoolClassIds(actor.schoolId);
    const course = await this.prisma.orm.Course.where({ id })
      .where((c) => c.deletedAt.isNull())
      .where((c) => c.classId.in(schoolIds.length ? schoolIds : ['__none__']))
      .include('teacher', (t) => t.select('id', 'firstName', 'lastName'))
      .include('class', (cl) => cl.select('id', 'name'))
      .include('chapters', (ch) =>
        ch
          .orderBy((c) => c.sortOrder.asc())
          .include('lessons', (l) => l.orderBy((x) => x.sortOrder.asc())),
      )
      .first();
    if (!course) throw new NotFoundException('Course not found');

    if (actor.role === Role.STUDENT || actor.role === Role.PARENT) {
      const studentId = await this.resolveStudentId(actor, childId);
      const classIds = await this.classIdsForStudent(studentId!);
      if (!classIds.includes(course.classId)) {
        throw new ForbiddenException('Not enrolled in this course');
      }
    } else if (actor.role === Role.TEACHER) {
      if (course.teacherId !== actor.id) {
        const homeroom = await this.prisma.orm.ClassRoom.where({
          id: course.classId,
          schoolId: actor.schoolId,
          teacherId: actor.id,
        })
          .where((r) => r.deletedAt.isNull())
          .select('id')
          .first();
        if (!homeroom) throw new ForbiddenException('Not your course');
      }
    }

    if (actor.role === Role.STUDENT || actor.role === Role.PARENT) {
      const studentId = await this.resolveStudentId(actor, childId);
      const today = new Date(
        Date.UTC(
          new Date().getUTCFullYear(),
          new Date().getUTCMonth(),
          new Date().getUTCDate(),
        ),
      );
      const assignments = await this.prisma.orm.Assignment.where({
        classId: course.classId,
        subject: course.name,
      })
        .where((a) => a.deletedAt.isNull())
        .where((a) => a.dueAt.gte(today))
        .include('completions', (c) =>
          c.where({ studentId: studentId! }).select('done'),
        )
        .orderBy((a) => a.dueAt.asc())
        .all();
      const unfinished = assignments
        .filter((a) => !(fromIntBool(a.completions[0]?.done) ?? false))
        .map((a) => ({
          id: a.id,
          title: a.title,
          type: a.type,
          subject: a.subject,
          dueAt: a.dueAt,
          description: a.description,
          done: false,
        }));

      return {
        ...course,
        unfinishedCount: unfinished.length,
        unfinishedAssignments: unfinished,
      };
    }

    return course;
  }

  async create(dto: CreateCourseDto, actor: AuthUser) {
    let cq = this.prisma.orm.ClassRoom.where({
      id: dto.classId,
      schoolId: actor.schoolId,
    }).where((r) => r.deletedAt.isNull());
    if (actor.role === Role.TEACHER) {
      cq = cq.where(teacherOwnsClassRoom(actor.id));
    }
    const cls = await cq.first();
    if (!cls) throw new ForbiddenException('Class not found');
    let teacherId: string;
    if (actor.role === Role.TEACHER) {
      teacherId = actor.id;
    } else if (dto.teacherId) {
      await assertSchoolTeacher(this.prisma, dto.teacherId, actor.schoolId);
      teacherId = dto.teacherId;
    } else if (cls.teacherId) {
      teacherId = cls.teacherId;
    } else {
      teacherId = actor.id;
    }
    return this.prisma.orm.Course.create({
      id: newId(),
      name: dto.name,
      description: dto.description || '',
      classId: dto.classId,
      teacherId,
    });
  }

  async update(id: string, dto: UpdateCourseDto, actor: AuthUser) {
    await this.assertCanEdit(id, actor);
    if (dto.classId) {
      const cls = await this.prisma.orm.ClassRoom.where({
        id: dto.classId,
        schoolId: actor.schoolId,
      })
        .where((r) => r.deletedAt.isNull())
        .first();
      if (!cls) throw new ForbiddenException('Class not found');
    }
    if (dto.teacherId) {
      await assertSchoolTeacher(this.prisma, dto.teacherId, actor.schoolId);
    }
    return this.prisma.orm.Course.where({ id }).update({
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.description !== undefined
        ? { description: dto.description }
        : {}),
      ...(dto.classId !== undefined ? { classId: dto.classId } : {}),
      ...(dto.teacherId !== undefined ? { teacherId: dto.teacherId } : {}),
    });
  }

  async remove(id: string, actor: AuthUser) {
    await this.assertCanEdit(id, actor);
    await this.prisma.orm.Course.where({ id }).update({
      deletedAt: new Date(),
    });
    return { ok: true };
  }

  async bulkRemove(ids: string[], actor: AuthUser) {
    if (!isAdminRole(actor.role)) {
      throw new ForbiddenException();
    }
    const schoolIds = await this.schoolClassIds(actor.schoolId);
    const count = await this.prisma.orm.Course.where((c) => c.id.in(ids))
      .where((c) => c.deletedAt.isNull())
      .where((c) => c.classId.in(schoolIds.length ? schoolIds : ['__none__']))
      .updateAndCount({ deletedAt: new Date() });
    return { ok: true, count };
  }

  async addChapter(courseId: string, dto: CreateChapterDto, actor: AuthUser) {
    await this.assertCanEdit(courseId, actor);
    const agg = await this.prisma.orm.Chapter.where({ courseId }).aggregate(
      (a) => ({ n: a.count() }),
    );
    return this.prisma.orm.Chapter.create({
      id: newId(),
      courseId,
      title: dto.title,
      sortOrder: dto.sortOrder ?? agg.n,
    });
  }

  async updateChapter(
    chapterId: string,
    dto: UpdateChapterDto,
    actor: AuthUser,
  ) {
    const chapter = await this.prisma.orm.Chapter.where({ id: chapterId })
      .include('course')
      .first();
    if (!chapter?.course || chapter.course.deletedAt) {
      throw new NotFoundException('Chapter not found');
    }
    await this.assertCanEdit(chapter.courseId, actor);
    return this.prisma.orm.Chapter.where({ id: chapterId }).update({
      ...(dto.title !== undefined ? { title: dto.title } : {}),
      ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
    });
  }

  async addLesson(chapterId: string, dto: CreateLessonDto, actor: AuthUser) {
    const chapter = await this.prisma.orm.Chapter.where({ id: chapterId })
      .include('course')
      .first();
    if (!chapter?.course || chapter.course.deletedAt) {
      throw new NotFoundException('Chapter not found');
    }
    await this.assertCanEdit(chapter.courseId, actor);
    const agg = await this.prisma.orm.Lesson.where({ chapterId }).aggregate(
      (a) => ({ n: a.count() }),
    );
    return this.prisma.orm.Lesson.create({
      id: newId(),
      chapterId,
      title: dto.title,
      description: dto.description || '',
      sortOrder: dto.sortOrder ?? agg.n,
    });
  }

  async updateLesson(lessonId: string, dto: UpdateLessonDto, actor: AuthUser) {
    const lesson = await this.prisma.orm.Lesson.where({ id: lessonId })
      .include('chapter', (ch) => ch.include('course'))
      .first();
    if (!lesson?.chapter?.course || lesson.chapter.course.deletedAt) {
      throw new NotFoundException('Lesson not found');
    }
    await this.assertCanEdit(lesson.chapter.courseId, actor);
    return this.prisma.orm.Lesson.where({ id: lessonId }).update({
      ...(dto.title !== undefined ? { title: dto.title } : {}),
      ...(dto.description !== undefined
        ? { description: dto.description }
        : {}),
      ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
    });
  }

  private async assertCanEdit(courseId: string, actor: AuthUser) {
    const schoolIds = await this.schoolClassIds(actor.schoolId);
    const course = await this.prisma.orm.Course.where({ id: courseId })
      .where((c) => c.deletedAt.isNull())
      .where((c) => c.classId.in(schoolIds.length ? schoolIds : ['__none__']))
      .first();
    if (!course) throw new NotFoundException('Course not found');
    if (actor.role === Role.TEACHER && course.teacherId !== actor.id) {
      throw new ForbiddenException('Not your course');
    }
    if (!isAdminRole(actor.role) && actor.role !== Role.TEACHER) {
      throw new ForbiddenException();
    }
  }
}
