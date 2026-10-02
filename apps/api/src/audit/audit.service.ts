import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/decorators';
import { AuditQueryDto } from './dto';

export type AuditWrite = {
  schoolId: string;
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  metadata?: Prisma.InputJsonValue;
};

@Injectable()
export class AuditService {
  constructor(private prisma: PrismaService) {}

  /** Append one audit row. Never throws to callers — logging must not break writes. */
  async log(entry: AuditWrite): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          schoolId: entry.schoolId,
          actorId: entry.actorId ?? null,
          action: entry.action,
          entityType: entry.entityType,
          entityId: entry.entityId ?? null,
          summary: entry.summary,
          metadata: entry.metadata ?? undefined,
        },
      });
    } catch {
      // Swallow — audit is best-effort relative to business writes
    }
  }

  async list(query: AuditQueryDto, actor: AuthUser) {
    const take = query.take ?? 100;
    const where: Prisma.AuditLogWhereInput = {
      schoolId: actor.schoolId,
      ...(query.action ? { action: query.action } : {}),
      ...(query.entityType ? { entityType: query.entityType } : {}),
      ...(query.actorId ? { actorId: query.actorId } : {}),
      ...(query.from || query.to
        ? {
            createdAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
      ...(query.q?.trim()
        ? {
            OR: [
              { summary: { contains: query.q.trim() } },
              { action: { contains: query.q.trim() } },
              { entityType: { contains: query.q.trim() } },
              { entityId: { contains: query.q.trim() } },
              { actor: { firstName: { contains: query.q.trim() } } },
              { actor: { lastName: { contains: query.q.trim() } } },
              { actor: { email: { contains: query.q.trim() } } },
            ],
          }
        : {}),
    };

    return this.prisma.auditLog.findMany({
      where,
      include: {
        actor: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            role: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take,
    });
  }
}
