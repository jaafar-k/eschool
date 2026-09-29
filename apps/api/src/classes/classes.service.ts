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
            deletedAt: null,
            ...teacherOwnsClassOrCourse(actor.id),
          }
        : { schoolId: actor.schoolId, deletedAt: null };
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
        ? { deletedAt: null, ...teacherOwnsClassOrCourse(actor.id) }
        : { deletedAt: null };

    const groups = await this.prisma.classGroup.findMany({
      where: { schoolId: actor.schoolId, deletedAt: null },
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
      where: { id, schoolId: actor.schoolId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Class group not found');
    return this.prisma.classGroup.update({ where: { id }, data: dto });
  }

  async removeGroup(id: string, actor: AuthUser) {
    const existing = await this.prisma.classGroup.findFirst({
      where: { id, schoolId: actor.schoolId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Class group not found');
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.classRoom.updateMany({
        where: { groupId: id, schoolId: actor.schoolId, deletedAt: null },
        data: { deletedAt: now },
      }),
      this.prisma.classGroup.update({
        where: { id },
        data: { deletedAt: now },
      }),
    ]);
    return { ok: true };
  }

  async bulkRemoveGroups(ids: string[], actor: AuthUser) {
    const groups = await this.prisma.classGroup.findMany({
      where: {
        id: { in: ids },
        schoolId: actor.schoolId,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (!groups.length) throw new NotFoundException('No class groups found');
    const groupIds = groups.map((g) => g.id);
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.classRoom.updateMany({
        where: {
          groupId: { in: groupIds },
          schoolId: actor.schoolId,
          deletedAt: null,
        },
        data: { deletedAt: now },
      }),
      this.prisma.classGroup.updateMany({
        where: { id: { in: groupIds } },
        data: { deletedAt: now },
      }),
    ]);
    return { ok: true, count: groupIds.length };
  }

  /** Teacher may access if ClassRoom.teacherId or any Course.teacherId matches. */
  private async assertClassAccess(id: string, actor: AuthUser) {
    const cls = await this.prisma.classRoom.findFirst({
      where: {
        id,
        schoolId: actor.schoolId,
        deletedAt: null,
        ...(actor.role === Role.TEACHER
          ? teacherOwnsClassOrCourse(actor.id)
          : {}),
      },
      include: {
        enrollments: {
          where: { student: { deletedAt: null } },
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
      where: { classId, deletedAt: null },
      include: {
        completions: {
          where: { studentId },
          select: { id: true, done: true, updatedAt: true },
        },
      },
      orderBy: { dueAt: 'asc' },
    });

    const grades = await this.prisma.gradeEntry.findMany({
      where: { classId, studentId, deletedAt: null },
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
        where: { id: dto.groupId, schoolId: actor.schoolId, deletedAt: null },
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
        where: { id: dto.groupId, schoolId: actor.schoolId, deletedAt: null },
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

  async remove(id: string, actor: AuthUser) {
    await this.findOne(id, actor);
    await this.prisma.classRoom.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    return { ok: true };
  }

  async bulkRemove(ids: string[], actor: AuthUser) {
    const result = await this.prisma.classRoom.updateMany({
      where: {
        id: { in: ids },
        schoolId: actor.schoolId,
        deletedAt: null,
      },
      data: { deletedAt: new Date() },
    });
    return { ok: true, count: result.count };
  }

  async enroll(classId: string, dto: EnrollDto, actor: AuthUser) {
    await this.findOne(classId, actor);
    const student = await this.prisma.user.findFirst({
      where: {
        id: dto.studentId,
        schoolId: actor.schoolId,
        role: Role.STUDENT,
        deletedAt: null,
      },
    });
    if (!student) throw new NotFoundException('Student not found');
    return this.prisma.enrollment.upsert({
      where: {
        classId_studentId: { classId, studentId: dto.studentId },
      },
      create: { classId, studentId: dto.studentId },
      update: {},
    });
  }

  async unenroll(classId: string, studentId: string, actor: AuthUser) {
    await this.findOne(classId, actor);
    const enrollment = await this.prisma.enrollment.findUnique({
      where: { classId_studentId: { classId, studentId } },
    });
    if (!enrollment) throw new NotFoundException('Enrollment not found');
    await this.prisma.enrollment.delete({ where: { id: enrollment.id } });
    return { ok: true };
  }

  async linkParent(dto: ParentLinkDto, actor: AuthUser) {
    const [parent, child] = await Promise.all([
      this.prisma.user.findFirst({
        where: {
          id: dto.parentId,
          schoolId: actor.schoolId,
          role: Role.PARENT,
          deletedAt: null,
        },
      }),
      this.prisma.user.findFirst({
        where: {
          id: dto.childId,
          schoolId: actor.schoolId,
          role: Role.STUDENT,
          deletedAt: null,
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
      where: { parentId: actor.id, child: { deletedAt: null } },
      include: { child: true },
    });
    return links.map((l) => sanitizeUser(l.child));
  }
}
