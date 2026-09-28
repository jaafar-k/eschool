import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateClassDto,
  CreateClassGroupDto,
  EnrollDto,
  ParentLinkDto,
  UpdateClassDto,
  UpdateClassGroupDto,
} from './dto';
import { AuthUser, sanitizeUser } from '../common/decorators';
import { teacherOwnsClassOrCourse } from '../common/teacher-access';

@Injectable()
export class ClassesService {
  constructor(private prisma: PrismaService) {}

  async findAll(actor: AuthUser) {
    const where =
      actor.role === Role.TEACHER
        ? {
            schoolId: actor.schoolId,
            ...teacherOwnsClassOrCourse(actor.id),
          }
        : { schoolId: actor.schoolId };
    return this.prisma.classRoom.findMany({
      where,
      include: {
        group: { select: { id: true, name: true, gradeLevel: true } },
        teacher: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
        _count: { select: { enrollments: true } },
      },
      orderBy: [{ group: { sortOrder: 'asc' } }, { name: 'asc' }],
    });
  }

  /** Main classes with nested sections (teacher-scoped). */
  async findGroups(actor: AuthUser) {
    const sectionWhere =
      actor.role === Role.TEACHER
        ? teacherOwnsClassOrCourse(actor.id)
        : {};

    const groups = await this.prisma.classGroup.findMany({
      where: { schoolId: actor.schoolId },
      include: {
        sections: {
          where: sectionWhere,
          include: {
            teacher: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
              },
            },
            _count: { select: { enrollments: true } },
          },
          orderBy: { name: 'asc' },
        },
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });

    if (actor.role === Role.TEACHER) {
      return groups.filter((g) => g.sections.length > 0);
    }
    return groups;
  }

  async createGroup(dto: CreateClassGroupDto, actor: AuthUser) {
    return this.prisma.classGroup.create({
      data: {
        name: dto.name,
        gradeLevel: dto.gradeLevel,
        sortOrder: dto.sortOrder ?? 0,
        schoolId: actor.schoolId,
      },
    });
  }

  async updateGroup(id: string, dto: UpdateClassGroupDto, actor: AuthUser) {
    const existing = await this.prisma.classGroup.findFirst({
      where: { id, schoolId: actor.schoolId },
    });
    if (!existing) throw new NotFoundException('Class group not found');
    return this.prisma.classGroup.update({ where: { id }, data: dto });
  }

  /** Teacher may access if ClassRoom.teacherId or any Course.teacherId matches. */
  private async assertClassAccess(id: string, actor: AuthUser) {
    const cls = await this.prisma.classRoom.findFirst({
      where: {
        id,
        schoolId: actor.schoolId,
        ...(actor.role === Role.TEACHER
          ? teacherOwnsClassOrCourse(actor.id)
          : {}),
      },
      include: {
        enrollments: {
          include: {
            student: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                role: true,
              },
            },
          },
        },
        teacher: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
      },
    });
    if (!cls) throw new NotFoundException('Class not found');
    return cls;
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

    const assignments = await this.prisma.assignment.findMany({
      where: { classId },
      include: {
        completions: {
          where: { studentId },
          select: { id: true, done: true, updatedAt: true },
        },
      },
      orderBy: { dueAt: 'asc' },
    });

    const grades = await this.prisma.gradeEntry.findMany({
      where: { classId, studentId },
      include: {
        course: { select: { id: true, name: true } },
        semester: { select: { id: true, name: true, sortOrder: true } },
      },
      orderBy: { datedAt: 'desc' },
    });

    return {
      student: enrolled.student,
      class: { id: cls.id, name: cls.name },
      assignments: assignments.map((a) => ({
        id: a.id,
        type: a.type,
        title: a.title,
        subject: a.subject,
        dueAt: a.dueAt,
        done: a.completions[0]?.done ?? false,
        completionId: a.completions[0]?.id ?? null,
      })),
      grades,
    };
  }

  async create(dto: CreateClassDto, actor: AuthUser) {
    if (dto.groupId) {
      const group = await this.prisma.classGroup.findFirst({
        where: { id: dto.groupId, schoolId: actor.schoolId },
      });
      if (!group) throw new NotFoundException('Class group not found');
    }
    return this.prisma.classRoom.create({
      data: {
        name: dto.name,
        gradeLevel: dto.gradeLevel,
        sectionCode: dto.sectionCode,
        groupId: dto.groupId,
        teacherId: dto.teacherId,
        schoolId: actor.schoolId,
      },
      include: {
        group: { select: { id: true, name: true, gradeLevel: true } },
      },
    });
  }

  async update(id: string, dto: UpdateClassDto, actor: AuthUser) {
    await this.findOne(id, actor);
    if (dto.groupId) {
      const group = await this.prisma.classGroup.findFirst({
        where: { id: dto.groupId, schoolId: actor.schoolId },
      });
      if (!group) throw new NotFoundException('Class group not found');
    }
    return this.prisma.classRoom.update({
      where: { id },
      data: dto,
      include: {
        group: { select: { id: true, name: true, gradeLevel: true } },
      },
    });
  }

  async enroll(classId: string, dto: EnrollDto, actor: AuthUser) {
    await this.findOne(classId, actor);
    return this.prisma.enrollment.upsert({
      where: {
        classId_studentId: { classId, studentId: dto.studentId },
      },
      create: { classId, studentId: dto.studentId },
      update: {},
    });
  }

  async linkParent(dto: ParentLinkDto, actor: AuthUser) {
    const [parent, child] = await Promise.all([
      this.prisma.user.findFirst({
        where: { id: dto.parentId, schoolId: actor.schoolId, role: Role.PARENT },
      }),
      this.prisma.user.findFirst({
        where: {
          id: dto.childId,
          schoolId: actor.schoolId,
          role: Role.STUDENT,
        },
      }),
    ]);
    if (!parent || !child) throw new NotFoundException('Parent or child not found');
    return this.prisma.parentLink.upsert({
      where: {
        parentId_childId: { parentId: dto.parentId, childId: dto.childId },
      },
      create: { parentId: dto.parentId, childId: dto.childId },
      update: {},
    });
  }

  async myChildren(actor: AuthUser) {
    if (actor.role !== Role.PARENT) {
      throw new ForbiddenException('Parents only');
    }
    const links = await this.prisma.parentLink.findMany({
      where: { parentId: actor.id },
      include: { child: true },
    });
    return links.map((l) => sanitizeUser(l.child));
  }
}
