import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto, UpdateUserDto } from './dto';
import { AuthUser, sanitizeUser } from '../common/decorators';
import { AuditService } from '../audit/audit.service';
import {
  emptyImportResult,
  parseCsv,
  requireHeaders,
  toCsv,
  type CsvImportResult,
} from '../common/csv';

/** Roles allowed via CSV import — never escalate to admin via file. */
const IMPORTABLE_ROLES = new Set<Role>([
  Role.STUDENT,
  Role.TEACHER,
  Role.PARENT,
]);

@Injectable()
export class UsersService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  /** School ADMIN cannot assign ORG_ADMIN; only ORG_ADMIN may. */
  private assertAssignableRole(role: Role | undefined, actor: AuthUser) {
    if (role == null) return;
    if (role === Role.ORG_ADMIN && actor.role !== Role.ORG_ADMIN) {
      throw new ForbiddenException('Only organization admins can assign ORG_ADMIN');
    }
  }

  async findAll(actor: AuthUser) {
    const users = await this.prisma.user.findMany({
      where: { schoolId: actor.schoolId, deletedAt: null },
      orderBy: [{ role: 'asc' }, { lastName: 'asc' }],
    });
    return users.map(sanitizeUser);
  }

  async findOne(id: string, actor: AuthUser) {
    const user = await this.prisma.user.findFirst({
      where: { id, schoolId: actor.schoolId, deletedAt: null },
    });
    if (!user) throw new NotFoundException('User not found');
    return sanitizeUser(user);
  }

  async create(dto: CreateUserDto, actor: AuthUser) {
    // Always bind to actor school — reject foreign schoolId (tenant isolation)
    if (dto.schoolId && dto.schoolId !== actor.schoolId) {
      throw new ForbiddenException('Cannot create users in another school');
    }
    this.assertAssignableRole(dto.role, actor);
    const schoolId = actor.schoolId;
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });
    if (existing && !existing.deletedAt) {
      throw new BadRequestException('Email already in use');
    }
    // Soft-deleted email: free the unique slot so a new account can reuse it
    if (existing?.deletedAt) {
      await this.prisma.user.update({
        where: { id: existing.id },
        data: { email: `deleted.${existing.id}.${existing.email}` },
      });
    }
    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = await this.prisma.user.create({
      data: {
        email: dto.email.toLowerCase(),
        passwordHash,
        firstName: dto.firstName,
        lastName: dto.lastName,
        role: dto.role,
        phone: dto.phone,
        schoolId,
      },
    });
    await this.audit.log({
      schoolId: actor.schoolId,
      actorId: actor.id,
      action: 'USER_CREATE',
      entityType: 'User',
      entityId: user.id,
      summary: `Created user ${user.email} (${user.role})`,
    });
    return sanitizeUser(user);
  }

  async update(id: string, dto: UpdateUserDto, actor: AuthUser) {
    const existingUser = await this.prisma.user.findFirst({
      where: { id, schoolId: actor.schoolId, deletedAt: null },
    });
    if (!existingUser) throw new NotFoundException('User not found');
    // Non-ORG_ADMIN cannot escalate to ORG_ADMIN or change an ORG_ADMIN's role
    this.assertAssignableRole(dto.role, actor);
    if (
      existingUser.role === Role.ORG_ADMIN &&
      actor.role !== Role.ORG_ADMIN &&
      dto.role != null
    ) {
      throw new ForbiddenException(
        'Only organization admins can change ORG_ADMIN users',
      );
    }
    const data: Record<string, unknown> = { ...dto };
    delete data.password;
    if (dto.email) {
      const email = dto.email.toLowerCase();
      const existing = await this.prisma.user.findUnique({ where: { email } });
      if (existing && existing.id !== id && !existing.deletedAt) {
        throw new BadRequestException('Email already in use');
      }
      if (existing?.deletedAt && existing.id !== id) {
        await this.prisma.user.update({
          where: { id: existing.id },
          data: { email: `deleted.${existing.id}.${existing.email}` },
        });
      }
      data.email = email;
    }
    if (dto.password) {
      data.passwordHash = await bcrypt.hash(dto.password, 10);
    }
    const user = await this.prisma.user.update({ where: { id }, data });
    await this.audit.log({
      schoolId: actor.schoolId,
      actorId: actor.id,
      action: 'USER_UPDATE',
      entityType: 'User',
      entityId: user.id,
      summary: `Updated user ${user.email}`,
    });
    return sanitizeUser(user);
  }

  async remove(id: string, actor: AuthUser) {
    if (id === actor.id) {
      throw new ForbiddenException('Cannot delete your own account');
    }
    const user = await this.prisma.user.findFirst({
      where: { id, schoolId: actor.schoolId, deletedAt: null },
    });
    if (!user) throw new NotFoundException('User not found');
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.refreshToken.deleteMany({ where: { userId: id } }),
      this.prisma.user.update({
        where: { id },
        data: {
          deletedAt: now,
          email: `deleted.${id}.${user.email}`,
        },
      }),
    ]);
    await this.audit.log({
      schoolId: actor.schoolId,
      actorId: actor.id,
      action: 'USER_DELETE',
      entityType: 'User',
      entityId: id,
      summary: `Deactivated user ${user.email}`,
    });
    return { ok: true };
  }

  async bulkRemove(ids: string[], actor: AuthUser) {
    const unique = [...new Set(ids)].filter((id) => id !== actor.id);
    if (!unique.length) {
      throw new BadRequestException('No deletable users selected');
    }
    const users = await this.prisma.user.findMany({
      where: {
        id: { in: unique },
        schoolId: actor.schoolId,
        deletedAt: null,
      },
    });
    if (!users.length) throw new NotFoundException('No users found');
    const now = new Date();
    await this.prisma.$transaction(
      users.flatMap((u) => [
        this.prisma.refreshToken.deleteMany({ where: { userId: u.id } }),
        this.prisma.user.update({
          where: { id: u.id },
          data: {
            deletedAt: now,
            email: `deleted.${u.id}.${u.email}`,
          },
        }),
      ]),
    );
    await this.audit.log({
      schoolId: actor.schoolId,
      actorId: actor.id,
      action: 'USER_BULK_DELETE',
      entityType: 'User',
      summary: `Deactivated ${users.length} users`,
      metadata: { count: users.length },
    });
    return { ok: true, count: users.length };
  }

  async exportCsv(actor: AuthUser): Promise<string> {
    const users = await this.prisma.user.findMany({
      where: { schoolId: actor.schoolId, deletedAt: null },
      orderBy: [{ role: 'asc' }, { lastName: 'asc' }],
    });
    const csv = toCsv(
      ['email', 'firstName', 'lastName', 'role', 'phone'],
      users.map((u) => [u.email, u.firstName, u.lastName, u.role, u.phone ?? '']),
    );
    await this.audit.log({
      schoolId: actor.schoolId,
      actorId: actor.id,
      action: 'USER_EXPORT',
      entityType: 'User',
      summary: `Exported ${users.length} users to CSV`,
      metadata: { count: users.length },
    });
    return csv;
  }

  async importCsv(buffer: Buffer, actor: AuthUser): Promise<CsvImportResult> {
    let parsed: ReturnType<typeof parseCsv>;
    try {
      parsed = parseCsv(buffer.toString('utf8'));
      requireHeaders(parsed.headers, [
        'email',
        'firstName',
        'lastName',
        'role',
      ]);
    } catch (e) {
      throw new BadRequestException(
        e instanceof Error ? e.message : 'Invalid CSV',
      );
    }

    const result = emptyImportResult();
    // 1-based data row numbers (header = row 1)
    let rowNum = 1;
    for (const row of parsed.rows) {
      rowNum++;
      const email = (row.email || '').toLowerCase().trim();
      const firstName = (row.firstName || '').trim();
      const lastName = (row.lastName || '').trim();
      const roleRaw = (row.role || '').trim().toUpperCase();
      const phone = (row.phone || '').trim() || undefined;
      const password = (row.password || '').trim();

      if (!email || !firstName || !lastName || !roleRaw) {
        result.errors.push({
          row: rowNum,
          message: 'email, firstName, lastName, and role are required',
        });
        continue;
      }
      if (!IMPORTABLE_ROLES.has(roleRaw as Role)) {
        result.errors.push({
          row: rowNum,
          message: `role must be one of STUDENT, TEACHER, PARENT (got ${roleRaw})`,
        });
        continue;
      }
      const role = roleRaw as Role;

      try {
        const existing = await this.prisma.user.findUnique({
          where: { email },
        });
        if (existing && !existing.deletedAt) {
          if (existing.schoolId !== actor.schoolId) {
            result.errors.push({
              row: rowNum,
              message: 'Email belongs to another school',
            });
            continue;
          }
          // Update within school — password optional
          const data: {
            firstName: string;
            lastName: string;
            role: Role;
            phone?: string | null;
            passwordHash?: string;
          } = { firstName, lastName, role, phone: phone ?? null };
          if (password) {
            if (password.length < 6) {
              result.errors.push({
                row: rowNum,
                message: 'password must be at least 6 characters',
              });
              continue;
            }
            data.passwordHash = await bcrypt.hash(password, 10);
          }
          await this.prisma.user.update({
            where: { id: existing.id },
            data,
          });
          result.updated++;
        } else {
          if (!password || password.length < 6) {
            result.errors.push({
              row: rowNum,
              message: 'password (min 6) required when creating a user',
            });
            continue;
          }
          if (existing?.deletedAt) {
            await this.prisma.user.update({
              where: { id: existing.id },
              data: { email: `deleted.${existing.id}.${existing.email}` },
            });
          }
          await this.prisma.user.create({
            data: {
              email,
              firstName,
              lastName,
              role,
              phone,
              schoolId: actor.schoolId,
              passwordHash: await bcrypt.hash(password, 10),
            },
          });
          result.created++;
        }
      } catch (e) {
        result.errors.push({
          row: rowNum,
          message: e instanceof Error ? e.message : 'Failed to import row',
        });
      }
    }

    await this.audit.log({
      schoolId: actor.schoolId,
      actorId: actor.id,
      action: 'USER_IMPORT',
      entityType: 'User',
      summary: `Imported users CSV (created ${result.created}, updated ${result.updated}, errors ${result.errors.length})`,
      metadata: {
        created: result.created,
        updated: result.updated,
        errorCount: result.errors.length,
      },
    });
    return result;
  }
}
