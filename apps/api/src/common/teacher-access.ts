import { NotFoundException } from '@nestjs/common';
import { or } from '@prisma/orm-sqlite/orm-client';
import { Role } from '../prisma/enums.js';
import type { PrismaService } from '../prisma/prisma.service.js';

/**
 * ClassRoom ownership: homeroom teacher OR any course teacher on that class.
 * Use only on ClassRoom collections: `.where(teacherOwnsClassRoom(teacherId))`.
 * For nested models (GradeEntry, Assignment, …) resolve IDs via
 * `classIdsOwnedByTeacher` then filter with `.classId.in(ids)`.
 */
export function teacherOwnsClassRoom(teacherId: string) {
  // `any` keeps `.where(fn)` on the callback overload (not ShorthandWhereFilter).
  return (r: any) =>
    or(
      r.teacherId.eq(teacherId),
      r.courses.some((c: any) => c.teacherId.eq(teacherId)),
    );
}

/** Ensure teacherId is an active TEACHER in the actor's school (FK integrity). */
export async function assertSchoolTeacher(
  prisma: PrismaService,
  teacherId: string,
  schoolId: string,
) {
  const teacher = await prisma.orm.User.where({
    id: teacherId,
    schoolId,
    role: Role.TEACHER,
  })
    .where((u) => u.deletedAt.isNull())
    .select('id')
    .first();
  if (!teacher) throw new NotFoundException('Teacher not found');
  return teacher;
}
