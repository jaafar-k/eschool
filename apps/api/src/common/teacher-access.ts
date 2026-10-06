import { or } from '@prisma/orm-sqlite/orm-client';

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
