import { or } from '@prisma/orm-sqlite/orm-client';
import type { PrismaService } from './prisma.service.js';

/** Class IDs in a school (optionally excluding soft-deleted). */
export async function classIdsForSchool(
  prisma: PrismaService,
  schoolId: string,
  opts?: { includeDeleted?: boolean },
): Promise<string[]> {
  let q = prisma.orm.ClassRoom.where({ schoolId });
  if (!opts?.includeDeleted) {
    q = q.where((c) => c.deletedAt.isNull());
  }
  const rows = await q.select('id').all();
  return rows.map((r) => r.id);
}

/** Class IDs a teacher owns (homeroom or any course on the class). */
export async function classIdsOwnedByTeacher(
  prisma: PrismaService,
  teacherId: string,
  schoolId?: string,
): Promise<string[]> {
  let q = prisma.orm.ClassRoom.where((c) =>
    or(
      c.teacherId.eq(teacherId),
      c.courses.some((course) => course.teacherId.eq(teacherId)),
    ),
  ).where((c) => c.deletedAt.isNull());
  if (schoolId) q = q.where({ schoolId });
  const rows = await q.select('id').all();
  return rows.map((r) => r.id);
}

/**
 * Prisma 8: to-one relation fields in `.where` are Orderable only (no `.eq`/`.isNull`).
 * Resolve related IDs first, then filter with `.in(...)` / FK equality.
 */
export function emptyInGuard(ids: string[]): string[] {
  // SQLite `IN ()` is invalid — callers should short-circuit when empty.
  return ids;
}
