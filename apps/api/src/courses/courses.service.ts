import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { isAdminRole } from '../common/roles';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/decorators';
import { teacherOwnsClassOrCourse } from '../common/teacher-access';
import {
  CourseQueryDto,
  CreateChapterDto,
  CreateCourseDto,
  CreateLessonDto,
  UpdateChapterDto,
  UpdateCourseDto,
  UpdateLessonDto,
} from './dto';

@Injectable()
export class CoursesService {
  constructor(private prisma: PrismaService) {}

  private async resolveStudentId(actor: AuthUser, childId?: string) {
    if (actor.role === Role.STUDENT) return actor.id;
    if (actor.role === Role.PARENT) {
      if (!childId) throw new ForbiddenException('childId required');
      const link = await this.prisma.parentLink.findUnique({
        where: {
          parentId_childId: { parentId: actor.id, childId },
        },
      });
      if (!link) throw new ForbiddenException('Not your child');
      return childId;
    }
    return null;
  }

  private async classIdsForStudent(studentId: string) {
    const enrollments = await this.prisma.enrollment.findMany({
      where: { studentId },
      select: { classId: true },
    });
    return enrollments.map((e) => e.classId);
  }

  async list(query: CourseQueryDto, actor: AuthUser) {
    let where: Record<string, unknown> = {
      deletedAt: null,
      class: { schoolId: actor.schoolId, deletedAt: null },
    };

    if (actor.role === Role.STUDENT || actor.role === Role.PARENT) {
      const studentId = await this.resolveStudentId(actor, query.childId);
      const classIds = await this.classIdsForStudent(studentId!);
      where = {
        deletedAt: null,
        classId: { in: classIds.length ? classIds : ['__none__'] },
      };
    } else if (actor.role === Role.TEACHER) {
      where = {
        deletedAt: null,
        class: { schoolId: actor.schoolId, deletedAt: null },
        OR: [
          { teacherId: actor.id },
          { class: { teacherId: actor.id } },
        ],
      };
    }

    const courses = await this.prisma.course.findMany({
      where,
      include: {
        teacher: {
          select: { id: true, firstName: true, lastName: true },
        },
        class: {
          select: {
            id: true,
            name: true,
            sectionCode: true,
            group: { select: { id: true, name: true } },
          },
        },
        _count: { select: { chapters: true } },
      },
      orderBy: [{ name: 'asc' }, { class: { name: 'asc' } }],
    });

    if (actor.role !== Role.STUDENT && actor.role !== Role.PARENT) {
      return courses;
    }

    const studentId = await this.resolveStudentId(actor, query.childId);
    const classIds = [...new Set(courses.map((c) => c.classId))];
    const assignments = await this.prisma.assignment.findMany({
      where: {
        classId: { in: classIds },
        deletedAt: null,
        dueAt: {
          gte: new Date(
            Date.UTC(
              new Date().getUTCFullYear(),
              new Date().getUTCMonth(),
              new Date().getUTCDate(),
            ),
          ),
        },
      },
      include: {
        completions: {
          where: { studentId: studentId! },
          select: { done: true },
        },
      },
    });

    return courses.map((c) => {
      const unfinished = assignments.filter(
        (a) =>
          a.classId === c.classId &&
          a.subject === c.name &&
          !(a.completions[0]?.done ?? false),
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
    const course = await this.prisma.course.findFirst({
      where: { id, deletedAt: null, class: { schoolId: actor.schoolId } },
      include: {
        teacher: {
          select: { id: true, firstName: true, lastName: true },
        },
        class: { select: { id: true, name: true } },
        chapters: {
          orderBy: { sortOrder: 'asc' },
          include: {
            lessons: { orderBy: { sortOrder: 'asc' } },
          },
        },
      },
    });
    if (!course) throw new NotFoundException('Course not found');

    if (actor.role === Role.STUDENT || actor.role === Role.PARENT) {
      const studentId = await this.resolveStudentId(actor, childId);
      const classIds = await this.classIdsForStudent(studentId!);
      if (!classIds.includes(course.classId)) {
        throw new ForbiddenException('Not enrolled in this course');
      }
    } else if (actor.role === Role.TEACHER) {
      // Same rule as list(): own course, or any course on a class you homeroom
      if (course.teacherId !== actor.id) {
        const homeroom = await this.prisma.classRoom.findFirst({
          where: {
            id: course.classId,
            schoolId: actor.schoolId,
            teacherId: actor.id,
            deletedAt: null,
          },
          select: { id: true },
        });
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
      const assignments = await this.prisma.assignment.findMany({
        where: {
          classId: course.classId,
          subject: course.name,
          deletedAt: null,
          dueAt: { gte: today },
        },
        include: {
          completions: {
            where: { studentId: studentId! },
            select: { done: true },
          },
        },
        orderBy: { dueAt: 'asc' },
      });
      const unfinished = assignments
        .filter((a) => !(a.completions[0]?.done ?? false))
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
    const cls = await this.prisma.classRoom.findFirst({
      where: {
        id: dto.classId,
        schoolId: actor.schoolId,
        deletedAt: null,
        ...(actor.role === Role.TEACHER
          ? teacherOwnsClassOrCourse(actor.id)
          : {}),
      },
    });
    if (!cls) throw new ForbiddenException('Class not found');
    // Teachers may only create courses they teach (cannot assign another teacher)
    const teacherId =
      actor.role === Role.TEACHER
        ? actor.id
        : dto.teacherId || cls.teacherId || actor.id;
    return this.prisma.course.create({
      data: {
        name: dto.name,
        description: dto.description || '',
        classId: dto.classId,
        teacherId,
      },
    });
  }

  async update(id: string, dto: UpdateCourseDto, actor: AuthUser) {
    await this.assertCanEdit(id, actor);
    if (dto.classId) {
      const cls = await this.prisma.classRoom.findFirst({
        where: { id: dto.classId, schoolId: actor.schoolId, deletedAt: null },
      });
      if (!cls) throw new ForbiddenException('Class not found');
    }
    if (dto.teacherId) {
      const teacher = await this.prisma.user.findFirst({
        where: {
          id: dto.teacherId,
          schoolId: actor.schoolId,
          role: Role.TEACHER,
          deletedAt: null,
        },
      });
      if (!teacher) throw new NotFoundException('Teacher not found');
    }
    return this.prisma.course.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description }
          : {}),
        ...(dto.classId !== undefined ? { classId: dto.classId } : {}),
        ...(dto.teacherId !== undefined ? { teacherId: dto.teacherId } : {}),
      },
    });
  }

  async remove(id: string, actor: AuthUser) {
    await this.assertCanEdit(id, actor);
    await this.prisma.course.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    return { ok: true };
  }

  async bulkRemove(ids: string[], actor: AuthUser) {
    if (!isAdminRole(actor.role)) {
      throw new ForbiddenException();
    }
    const result = await this.prisma.course.updateMany({
      where: {
        id: { in: ids },
        deletedAt: null,
        class: { schoolId: actor.schoolId },
      },
      data: { deletedAt: new Date() },
    });
    return { ok: true, count: result.count };
  }

  async addChapter(courseId: string, dto: CreateChapterDto, actor: AuthUser) {
    await this.assertCanEdit(courseId, actor);
    const count = await this.prisma.chapter.count({ where: { courseId } });
    return this.prisma.chapter.create({
      data: {
        courseId,
        title: dto.title,
        sortOrder: dto.sortOrder ?? count,
      },
    });
  }

  async updateChapter(
    chapterId: string,
    dto: UpdateChapterDto,
    actor: AuthUser,
  ) {
    const chapter = await this.prisma.chapter.findFirst({
      where: {
        id: chapterId,
        course: { deletedAt: null, class: { schoolId: actor.schoolId } },
      },
    });
    if (!chapter) throw new NotFoundException('Chapter not found');
    await this.assertCanEdit(chapter.courseId, actor);
    return this.prisma.chapter.update({
      where: { id: chapterId },
      data: {
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
      },
    });
  }

  async addLesson(chapterId: string, dto: CreateLessonDto, actor: AuthUser) {
    const chapter = await this.prisma.chapter.findFirst({
      where: {
        id: chapterId,
        course: { deletedAt: null, class: { schoolId: actor.schoolId } },
      },
      include: { course: true },
    });
    if (!chapter) throw new NotFoundException('Chapter not found');
    await this.assertCanEdit(chapter.courseId, actor);
    const count = await this.prisma.lesson.count({ where: { chapterId } });
    return this.prisma.lesson.create({
      data: {
        chapterId,
        title: dto.title,
        description: dto.description || '',
        sortOrder: dto.sortOrder ?? count,
      },
    });
  }

  async updateLesson(lessonId: string, dto: UpdateLessonDto, actor: AuthUser) {
    const lesson = await this.prisma.lesson.findFirst({
      where: {
        id: lessonId,
        chapter: {
          course: { deletedAt: null, class: { schoolId: actor.schoolId } },
        },
      },
      include: { chapter: true },
    });
    if (!lesson) throw new NotFoundException('Lesson not found');
    await this.assertCanEdit(lesson.chapter.courseId, actor);
    return this.prisma.lesson.update({
      where: { id: lessonId },
      data: {
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description }
          : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
      },
    });
  }

  private async assertCanEdit(courseId: string, actor: AuthUser) {
    const course = await this.prisma.course.findFirst({
      where: {
        id: courseId,
        deletedAt: null,
        class: { schoolId: actor.schoolId },
      },
    });
    if (!course) throw new NotFoundException('Course not found');
    if (actor.role === Role.TEACHER && course.teacherId !== actor.id) {
      throw new ForbiddenException('Not your course');
    }
    if (!isAdminRole(actor.role) && actor.role !== Role.TEACHER) {
      throw new ForbiddenException();
    }
  }
}
