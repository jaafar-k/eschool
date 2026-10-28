import { Injectable } from '@nestjs/common';
import { or } from '@prisma/orm-sqlite/orm-client';
import { PrismaService } from '../prisma/prisma.service.js';
import { newId } from '../prisma/ids.js';
import { AuthUser } from '../common/decorators.js';
import { AuditQueryDto } from './dto.js';

export type AuditWrite = {
  schoolId: string;
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  metadata?: Record<string, unknown>;
};

@Injectable()
export class AuditService {
  constructor(private prisma: PrismaService) {}

  /** Append one audit row. Never throws to callers - logging must not break writes. */
  async log(entry: AuditWrite): Promise<void> {
    try {
      await this.prisma.orm.AuditLog.create({
        id: newId(),
        schoolId: entry.schoolId,
        actorId: entry.actorId ?? null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        summary: entry.summary,
        metadata: (entry.metadata ?? null) as any,
        createdAt: new Date(),
      });
    } catch {
      // Swallow - audit is best-effort relative to business writes
    }
  }

  async list(query: AuditQueryDto, actor: AuthUser) {
    const limit = Math.min(
      Math.max(query.limit ?? query.take ?? 50, 1),
      100,
    );
    const offset = Math.max(query.offset ?? 0, 0);
    let q = this.prisma.orm.AuditLog.where({ schoolId: actor.schoolId });

    if (query.action) q = q.where({ action: query.action });
    if (query.entityType) q = q.where({ entityType: query.entityType });
    if (query.actorId) q = q.where({ actorId: query.actorId });
    if (query.from) q = q.where((r) => r.createdAt.gte(new Date(query.from!)));
    if (query.to) q = q.where((r) => r.createdAt.lte(new Date(query.to!)));

    const needle = query.q?.trim();
    if (needle) {
      const like = `%${needle}%`;
      // To-one actor fields are Orderable-only - resolve matching actor IDs first
      const matchingActors = await this.prisma.orm.User.where({
        schoolId: actor.schoolId,
      })
        .where((u) =>
          or(
            u.firstName.like(like),
            u.lastName.like(like),
            u.email.like(like),
          ),
        )
        .select('id')
        .all();
      const actorIds = matchingActors.map((a) => a.id);
      q = q.where((r) =>
        or(
          r.summary.like(like),
          r.action.like(like),
          r.entityType.like(like),
          r.entityId.like(like),
          ...(actorIds.length ? [r.actorId.in(actorIds)] : []),
        ),
      );
    }

    const listQ = q
      .include('actor', (a) =>
        a.select('id', 'firstName', 'lastName', 'email', 'role'),
      )
      .orderBy((r) => r.createdAt.desc());
    const [countRow, logs] = await Promise.all([
      q.aggregate((a) => ({ n: a.count() })),
      listQ.limit(limit).offset(offset).all(),
    ]);
    const total = countRow.n;
    return {
      logs,
      total,
      hasMore: offset + logs.length < total,
      limit,
      offset,
    };
  }
}
