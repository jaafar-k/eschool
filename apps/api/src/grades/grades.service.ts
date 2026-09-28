import { ForbiddenException, Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/decorators';
import { CreateGradeDto, GradeQueryDto } from './dto';
import { teacherOwnsClassOrCourse } from '../common/teacher-access';

@Injectable()
export class GradesService {
  constructor(private prisma: PrismaService) {}

  private async assertTeacherClassAccess(classId: string, actor: AuthUser) {
    const cls = await this.prisma.classRoom.findFirst({
      where: {
        id: classId,
        schoolId: actor.schoolId,
        ...(actor.role === Role.TEACHER
          ? teacherOwnsClassOrCourse(actor.id)
          : {}),
      },
      include: { courses: { select: { teacherId: true } } },
    });
    if (!cls) throw new ForbiddenException('Class not found');
    if (actor.role === Role.ADMIN) return cls;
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
          class: { schoolId: actor.schoolId },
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
        where: { id: dto.semesterId, schoolId: actor.schoolId },
      });
      if (!semester) throw new ForbiddenException('Semester not found');
    }

    return this.prisma.gradeEntry.create({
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
        ...(studentId ? { studentId } : {}),
        ...(query.classId ? { classId: query.classId } : {}),
        class: {
          schoolId: actor.schoolId,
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
}
