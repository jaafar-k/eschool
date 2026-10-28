import { and, or } from '@prisma/orm-sqlite/orm-client';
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

/** Active (non-soft-deleted) class IDs a student is enrolled in. */
export async function classIdsForStudent(
  prisma: PrismaService,
  studentId: string,
): Promise<string[]> {
  const enrollments = await prisma.orm.Enrollment.where({ studentId })
    .select('classId')
    .all();
  const ids = enrollments.map((e) => e.classId);
  if (!ids.length) return [];
  const active = await prisma.orm.ClassRoom.where((c) => c.id.in(ids))
    .where((c) => c.deletedAt.isNull())
    .select('id')
    .all();
  return active.map((r) => r.id);
}

/** Class IDs a teacher owns (homeroom or any active course on the class). */
export async function classIdsOwnedByTeacher(
  prisma: PrismaService,
  teacherId: string,
  schoolId?: string,
): Promise<string[]> {
  let q = prisma.orm.ClassRoom.where((c) =>
    or(
      c.teacherId.eq(teacherId),
      c.courses.some((course) =>
        and(course.teacherId.eq(teacherId), course.deletedAt.isNull()),
      ),
    ),
  ).where((c) => c.deletedAt.isNull());
  if (schoolId) q = q.where({ schoolId });
  const rows = await q.select('id').all();
  return rows.map((r) => r.id);
}

/**
 * Prisma 8: to-one relation fields in ORM `.where` are Orderable only (no `.eq`/`.isNull`).
 * Prefer SQL joins for school-wide aggregates/lists; use `.in(...)` only for small ID sets.
 */
export function emptyInGuard(ids: string[]): string[] {
  // SQLite `IN ()` is invalid - callers should short-circuit when empty.
  return ids;
}

/** COUNT messages in a school since `since` via JOIN - no conversation ID dump. */
export async function countMessagesSinceForSchool(
  prisma: PrismaService,
  schoolId: string,
  since: Date,
): Promise<number> {
  const plan = prisma.sql.Message.innerJoin(
    prisma.sql.Conversation,
    (f, fns) => fns.eq(f.Message.conversationId, f.Conversation.id),
  )
    .select('n', (_f, fns) => fns.count())
    .where((f, fns) =>
      fns.and(
        fns.eq(f.Conversation.schoolId, schoolId),
        fns.gte(f.Message.createdAt, since),
      ),
    )
    .build();
  const rows = await prisma.queryPlan<{ n: number }>(plan);
  return Number(rows[0]?.n ?? 0);
}

/** COUNT comments by school authors since `since` via JOIN - no user ID dump. */
export async function countCommentsSinceForSchool(
  prisma: PrismaService,
  schoolId: string,
  since: Date,
): Promise<number> {
  const plan = prisma.sql.Comment.innerJoin(prisma.sql.User, (f, fns) =>
    fns.eq(f.Comment.authorId, f.User.id),
  )
    .select('n', (_f, fns) => fns.count())
    .where((f, fns) =>
      fns.and(
        fns.eq(f.User.schoolId, schoolId),
        fns.eq(f.User.deletedAt, null),
        fns.gte(f.Comment.createdAt, since),
      ),
    )
    .build();
  const rows = await prisma.queryPlan<{ n: number }>(plan);
  return Number(rows[0]?.n ?? 0);
}

export type SchoolModerationVisibility = 'all' | 'hidden' | 'visible';

export type SchoolMessageIdQuery = {
  schoolId: string;
  take: number;
  offset?: number;
  visibility?: SchoolModerationVisibility;
  from?: Date;
  to?: Date;
  /** LIKE pattern, e.g. `%foo%` */
  bodyLike?: string;
  senderIds?: string[];
  conversationIds?: string[];
};

/** Message IDs in a school via Conversation JOIN (paginated) - no full-school ID dump. */
export async function messageIdsForSchool(
  prisma: PrismaService,
  opts: SchoolMessageIdQuery,
): Promise<{ ids: string[]; total: number }> {
  const {
    schoolId,
    take,
    offset = 0,
    visibility = 'all',
    from,
    to,
    bodyLike,
    senderIds,
    conversationIds,
  } = opts;

  // Shared filter fold - SQL builder predicate types don't compose cleanly in arrays
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const whereFn = (f: any, fns: any) => {
    let pred = fns.eq(f.Conversation.schoolId, schoolId);
    const and = (next: unknown) => {
      pred = fns.and(pred, next);
    };
    if (visibility === 'hidden') and(fns.ne(f.Message.hiddenAt, null));
    if (visibility === 'visible') and(fns.eq(f.Message.hiddenAt, null));
    if (from) and(fns.gte(f.Message.createdAt, from));
    if (to) and(fns.lte(f.Message.createdAt, to));

    if (bodyLike || senderIds?.length || conversationIds?.length) {
      let search: unknown;
      const orWith = (next: unknown) => {
        search = search ? fns.or(search, next) : next;
      };
      if (bodyLike) orWith(fns.raw`${f.Message.body} LIKE ${bodyLike}`);
      if (senderIds?.length) orWith(fns.in(f.Message.senderId, senderIds));
      if (conversationIds?.length) {
        orWith(fns.in(f.Message.conversationId, conversationIds));
      }
      if (search) and(search);
    }
    return pred;
  };

  const pagePlan = prisma.sql.Message.innerJoin(
    prisma.sql.Conversation,
    (f, fns) => fns.eq(f.Message.conversationId, f.Conversation.id),
  )
    .select('id', (f) => f.Message.id)
    .where(whereFn)
    .orderBy((f) => f.Message.createdAt, { direction: 'desc' })
    .limit(take)
    .offset(offset)
    .build();

  const countPlan = prisma.sql.Message.innerJoin(
    prisma.sql.Conversation,
    (f, fns) => fns.eq(f.Message.conversationId, f.Conversation.id),
  )
    .select('n', (_f, fns) => fns.count())
    .where(whereFn)
    .build();

  const [rows, countRows] = await Promise.all([
    prisma.queryPlan<{ id: string }>(pagePlan),
    prisma.queryPlan<{ n: number }>(countPlan),
  ]);
  return {
    ids: rows.map((r) => r.id),
    total: Number(countRows[0]?.n ?? 0),
  };
}

export type SchoolCommentIdQuery = {
  schoolId: string;
  take: number;
  offset?: number;
  visibility?: SchoolModerationVisibility;
  targetType?: string;
  from?: Date;
  to?: Date;
  bodyLike?: string;
  authorIds?: string[];
};

/** Comment IDs by school authors via User JOIN (paginated) - no full-school ID dump. */
export async function commentIdsForSchool(
  prisma: PrismaService,
  opts: SchoolCommentIdQuery,
): Promise<{ ids: string[]; total: number }> {
  const {
    schoolId,
    take,
    offset = 0,
    visibility = 'all',
    targetType,
    from,
    to,
    bodyLike,
    authorIds,
  } = opts;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const whereFn = (f: any, fns: any) => {
    let pred = fns.eq(f.User.schoolId, schoolId);
    const and = (next: unknown) => {
      pred = fns.and(pred, next);
    };
    if (targetType) and(fns.eq(f.Comment.targetType, targetType));
    if (visibility === 'hidden') and(fns.ne(f.Comment.hiddenAt, null));
    if (visibility === 'visible') and(fns.eq(f.Comment.hiddenAt, null));
    if (from) and(fns.gte(f.Comment.createdAt, from));
    if (to) and(fns.lte(f.Comment.createdAt, to));

    if (bodyLike || authorIds?.length) {
      let search: unknown;
      const orWith = (next: unknown) => {
        search = search ? fns.or(search, next) : next;
      };
      if (bodyLike) orWith(fns.raw`${f.Comment.body} LIKE ${bodyLike}`);
      if (authorIds?.length) orWith(fns.in(f.Comment.authorId, authorIds));
      if (search) and(search);
    }
    return pred;
  };

  const pagePlan = prisma.sql.Comment.innerJoin(prisma.sql.User, (f, fns) =>
    fns.eq(f.Comment.authorId, f.User.id),
  )
    .select('id', (f) => f.Comment.id)
    .where(whereFn)
    .orderBy((f) => f.Comment.createdAt, { direction: 'desc' })
    .limit(take)
    .offset(offset)
    .build();

  const countPlan = prisma.sql.Comment.innerJoin(prisma.sql.User, (f, fns) =>
    fns.eq(f.Comment.authorId, f.User.id),
  )
    .select('n', (_f, fns) => fns.count())
    .where(whereFn)
    .build();

  const [rows, countRows] = await Promise.all([
    prisma.queryPlan<{ id: string }>(pagePlan),
    prisma.queryPlan<{ n: number }>(countPlan),
  ]);
  return {
    ids: rows.map((r) => r.id),
    total: Number(countRows[0]?.n ?? 0),
  };
}
