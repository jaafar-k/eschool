import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { or } from '@prisma/orm-sqlite/orm-client';
import { Role } from '../prisma/enums.js';
import { PrismaService, type AppDb } from '../prisma/prisma.service.js';
import { newId } from '../prisma/ids.js';
import { CreateUserDto, UpdateUserDto } from './dto.js';
import { AuthUser, sanitizeUser, userSafeFields } from '../common/decorators.js';
import { AuditService } from '../audit/audit.service.js';
import {
  emptyImportResult,
  parseCsv,
  requireHeaders,
  toCsv,
  type CsvImportResult,
} from '../common/csv.js';

export type ListUsersOpts = {
  limit?: number;
  offset?: number;
  q?: string;
  role?: Role;
  sort?: 'name' | 'email' | 'role';
  dir?: 'asc' | 'desc';
};

/** Roles allowed via CSV import - never escalate to admin via file. */
const IMPORTABLE_ROLES = new Set<Role>([
  Role.STUDENT,
  Role.TEACHER,
  Role.PARENT,
]);

function sqlQuote(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

/** Raw affected-count plan from a full SQL string (tx exposes execute, not raw). */
function rawAffectedCount(raw: AppDb['raw'], sql: string) {
  const strings = [sql] as unknown as TemplateStringsArray;
  (strings as { raw: readonly string[] }).raw = [sql];
  return raw.sql(strings).affectedCount().build();
}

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

  async findAll(actor: AuthUser, opts: ListUsersOpts = {}) {
    const limit = Math.min(Math.max(opts.limit ?? 50, 1), 100);
    const offset = Math.max(opts.offset ?? 0, 0);
    const desc = opts.dir === 'desc';
    const sort = opts.sort ?? 'name';

    let base = this.prisma.orm.User.where({ schoolId: actor.schoolId }).where(
      (u) => u.deletedAt.isNull(),
    );
    if (opts.role) {
      base = base.where({ role: opts.role });
    }
    const q = opts.q?.trim();
    if (q) {
      const like = `%${q}%`;
      base = base.where((u) =>
        or(u.firstName.like(like), u.lastName.like(like), u.email.like(like)),
      );
    }

    let listQ = base.select(...userSafeFields);
    if (sort === 'email') {
      listQ = listQ.orderBy((u) => (desc ? u.email.desc() : u.email.asc()));
    } else if (sort === 'role') {
      listQ = listQ.orderBy([
        (u) => (desc ? u.role.desc() : u.role.asc()),
        (u) => u.lastName.asc(),
      ]);
    } else {
      listQ = listQ.orderBy([
        (u) => (desc ? u.lastName.desc() : u.lastName.asc()),
        (u) => u.firstName.asc(),
      ]);
    }

    const [countRow, users] = await Promise.all([
      base.aggregate((a) => ({ n: a.count() })),
      listQ.limit(limit).offset(offset).all(),
    ]);
    const total = countRow.n;
    return {
      users,
      total,
      hasMore: offset + users.length < total,
      limit,
      offset,
    };
  }

  async findOne(id: string, actor: AuthUser) {
    const user = await this.prisma.orm.User.where({
      id,
      schoolId: actor.schoolId,
    })
      .where((u) => u.deletedAt.isNull())
      .select(...userSafeFields)
      .first();
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async create(dto: CreateUserDto, actor: AuthUser) {
    // Always bind to actor school - reject foreign schoolId (tenant isolation)
    if (dto.schoolId && dto.schoolId !== actor.schoolId) {
      throw new ForbiddenException('Cannot create users in another school');
    }
    this.assertAssignableRole(dto.role, actor);
    const schoolId = actor.schoolId;
    const existing = await this.prisma.orm.User.where({
      email: dto.email.toLowerCase(),
    }).first();
    if (existing && !existing.deletedAt) {
      throw new BadRequestException('Email already in use');
    }
    const passwordHash = await bcrypt.hash(dto.password, 10);
    const userId = newId();
    const email = dto.email.toLowerCase();
    // Soft-deleted email rename + create must be atomic (unique email)
    const user = await this.prisma.transaction(async (tx) => {
      if (existing?.deletedAt) {
        await tx.orm.User.where({ id: existing.id }).update({
          email: `deleted.${existing.id}.${existing.email}`,
        });
      }
      return tx.orm.User.create({
        id: userId,
        email,
        passwordHash,
        firstName: dto.firstName,
        lastName: dto.lastName,
        role: dto.role,
        phone: dto.phone ?? null,
        schoolId,
        createdAt: new Date(),
      });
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
    const existingUser = await this.prisma.orm.User.where({
      id,
      schoolId: actor.schoolId,
    })
      .where((u) => u.deletedAt.isNull())
      .first();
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
    if (dto.password) {
      data.passwordHash = await bcrypt.hash(dto.password, 10);
    }
    let softDeleteRename: { id: string; email: string } | null = null;
    if (dto.email) {
      const email = dto.email.toLowerCase();
      const existing = await this.prisma.orm.User.where({ email }).first();
      if (existing && existing.id !== id && !existing.deletedAt) {
        throw new BadRequestException('Email already in use');
      }
      if (existing?.deletedAt && existing.id !== id) {
        softDeleteRename = {
          id: existing.id,
          email: `deleted.${existing.id}.${existing.email}`,
        };
      }
      data.email = email;
    }
    const passwordChanged = Boolean(dto.password);
    const user = await this.prisma.transaction(async (tx) => {
      if (softDeleteRename) {
        await tx.orm.User.where({ id: softDeleteRename.id }).update({
          email: softDeleteRename.email,
        });
      }
      // Password change invalidates every device session for this user.
      if (passwordChanged) {
        await tx.orm.RefreshToken.where({ userId: id }).delete();
      }
      return tx.orm.User.where({ id }).update(data);
    });
    if (!user) throw new NotFoundException('User not found');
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
    const user = await this.prisma.orm.User.where({
      id,
      schoolId: actor.schoolId,
    })
      .where((u) => u.deletedAt.isNull())
      .first();
    if (!user) throw new NotFoundException('User not found');
    const now = new Date();
    await this.prisma.transaction(async (tx) => {
      await tx.orm.RefreshToken.where({ userId: id }).delete();
      await tx.execute(
        rawAffectedCount(
          this.prisma.raw,
          `UPDATE User SET deletedAt = ${sqlQuote(now.toISOString())}, email = ${sqlQuote(`deleted.${id}.${user.email}`)} WHERE id = ${sqlQuote(id)} AND deletedAt IS NULL`,
        ),
      );
    });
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
    const users = await this.prisma.orm.User.where((u) => u.id.in(unique))
      .where({ schoolId: actor.schoolId })
      .where((u) => u.deletedAt.isNull())
      .select('id', 'email')
      .all();
    if (!users.length) throw new NotFoundException('No users found');
    const userIds = users.map((u) => u.id);
    const now = new Date();
    // 2 statements total - revoke sessions + soft-delete/free emails (no N-row loop)
    await this.prisma.transaction(async (tx) => {
      await tx.orm.RefreshToken.where((t) => t.userId.in(userIds)).delete();
      await tx.execute(
        rawAffectedCount(
          this.prisma.raw,
          `UPDATE User SET deletedAt = ${sqlQuote(now.toISOString())}, email = 'deleted.' || id || '.' || email WHERE id IN (${userIds.map(sqlQuote).join(',')}) AND deletedAt IS NULL`,
        ),
      );
    });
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
    // Select only CSV columns - avoid loading passwordHash into memory
    const users = await this.prisma.orm.User.where({ schoolId: actor.schoolId })
      .where((u) => u.deletedAt.isNull())
      .select('email', 'firstName', 'lastName', 'role', 'phone')
      .orderBy([(u) => u.role.asc(), (u) => u.lastName.asc()])
      .all();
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
    type Pending = {
      row: number;
      email: string;
      firstName: string;
      lastName: string;
      role: Role;
      phone: string | undefined;
      password: string;
    };
    const pending: Pending[] = [];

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
      pending.push({
        row: rowNum,
        email,
        firstName,
        lastName,
        role: roleRaw as Role,
        phone,
        password,
      });
    }

    if (!pending.length) {
      await this.audit.log({
        schoolId: actor.schoolId,
        actorId: actor.id,
        action: 'USER_IMPORT',
        entityType: 'User',
        summary: `Imported users CSV (created 0, updated 0, errors ${result.errors.length})`,
        metadata: {
          created: 0,
          updated: 0,
          errorCount: result.errors.length,
        },
      });
      return result;
    }

    // One lookup for all emails in the file (no passwordHash)
    const emails = [...new Set(pending.map((p) => p.email))];
    const existingUsers = await this.prisma.orm.User.where((u) =>
      u.email.in(emails),
    )
      .select('id', 'email', 'schoolId', 'deletedAt')
      .all();
    const existingByEmail = new Map(
      existingUsers.map((u) => [u.email.toLowerCase(), u]),
    );

    type CreateRow = {
      id: string;
      email: string;
      firstName: string;
      lastName: string;
      role: Role;
      phone: string | null;
      schoolId: string;
      passwordHash: string;
      createdAt: Date;
    };
    const createsByEmail = new Map<string, CreateRow>();
    type UpdateRow = {
      id: string;
      firstName: string;
      lastName: string;
      role: Role;
      phone: string | null;
      passwordHash?: string;
    };
    const updatesById = new Map<string, UpdateRow>();
    type SoftDeleteRename = { id: string; email: string };
    const softDeleteRenames: SoftDeleteRename[] = [];

    // Cache bcrypt hashes for repeated passwords in the same file
    const hashCache = new Map<string, string>();
    const hashPassword = async (password: string) => {
      let hash = hashCache.get(password);
      if (!hash) {
        hash = await bcrypt.hash(password, 10);
        hashCache.set(password, hash);
      }
      return hash;
    };

    for (const p of pending) {
      const pendingCreate = createsByEmail.get(p.email);
      if (pendingCreate) {
        // Later CSV row for same email merges into the pending create
        if (p.password) {
          if (p.password.length < 6) {
            result.errors.push({
              row: p.row,
              message: 'password must be at least 6 characters',
            });
            continue;
          }
          pendingCreate.passwordHash = await hashPassword(p.password);
        }
        pendingCreate.firstName = p.firstName;
        pendingCreate.lastName = p.lastName;
        pendingCreate.role = p.role;
        pendingCreate.phone = p.phone ?? null;
        continue;
      }

      const existing = existingByEmail.get(p.email);
      if (existing && !existing.deletedAt) {
        if (existing.schoolId !== actor.schoolId) {
          result.errors.push({
            row: p.row,
            message: 'Email belongs to another school',
          });
          continue;
        }
        const data: UpdateRow = {
          id: existing.id,
          firstName: p.firstName,
          lastName: p.lastName,
          role: p.role,
          phone: p.phone ?? null,
        };
        if (p.password) {
          if (p.password.length < 6) {
            result.errors.push({
              row: p.row,
              message: 'password must be at least 6 characters',
            });
            continue;
          }
          data.passwordHash = await hashPassword(p.password);
        }
        updatesById.set(existing.id, data);
      } else {
        if (!p.password || p.password.length < 6) {
          result.errors.push({
            row: p.row,
            message: 'password (min 6) required when creating a user',
          });
          continue;
        }
        if (existing?.deletedAt) {
          softDeleteRenames.push({
            id: existing.id,
            email: `deleted.${existing.id}.${existing.email}`,
          });
          existingByEmail.delete(p.email);
        }
        createsByEmail.set(p.email, {
          id: newId(),
          email: p.email,
          firstName: p.firstName,
          lastName: p.lastName,
          role: p.role,
          phone: p.phone ?? null,
          schoolId: actor.schoolId,
          passwordHash: await hashPassword(p.password),
          createdAt: new Date(),
        });
      }
    }

    const toCreate = [...createsByEmail.values()];
    const toUpdate = [...updatesById.values()];

    try {
      await this.prisma.transaction(async (tx) => {
        // Set-based renames / updates - avoid N single-row awaits in the write tx
        if (softDeleteRenames.length) {
          const cases = softDeleteRenames
            .map((r) => `WHEN ${sqlQuote(r.id)} THEN ${sqlQuote(r.email)}`)
            .join(' ');
          const ids = softDeleteRenames.map((r) => sqlQuote(r.id)).join(',');
          await tx.execute(
            rawAffectedCount(
              this.prisma.raw,
              `UPDATE User SET email = CASE id ${cases} END WHERE id IN (${ids})`,
            ),
          );
        }
        if (toUpdate.length) {
          const ids = toUpdate.map((u) => sqlQuote(u.id)).join(',');
          const firstName = toUpdate
            .map((u) => `WHEN ${sqlQuote(u.id)} THEN ${sqlQuote(u.firstName)}`)
            .join(' ');
          const lastName = toUpdate
            .map((u) => `WHEN ${sqlQuote(u.id)} THEN ${sqlQuote(u.lastName)}`)
            .join(' ');
          const role = toUpdate
            .map((u) => `WHEN ${sqlQuote(u.id)} THEN ${sqlQuote(u.role)}`)
            .join(' ');
          const phone = toUpdate
            .map((u) =>
              u.phone == null
                ? `WHEN ${sqlQuote(u.id)} THEN NULL`
                : `WHEN ${sqlQuote(u.id)} THEN ${sqlQuote(u.phone)}`,
            )
            .join(' ');
          const password = toUpdate
            .map((u) =>
              u.passwordHash
                ? `WHEN ${sqlQuote(u.id)} THEN ${sqlQuote(u.passwordHash)}`
                : `WHEN ${sqlQuote(u.id)} THEN passwordHash`,
            )
            .join(' ');
          await tx.execute(
            rawAffectedCount(
              this.prisma.raw,
              `UPDATE User SET firstName = CASE id ${firstName} END, lastName = CASE id ${lastName} END, role = CASE id ${role} END, phone = CASE id ${phone} END, passwordHash = CASE id ${password} END WHERE id IN (${ids})`,
            ),
          );
          const passwordChangedIds = toUpdate
            .filter((u) => u.passwordHash)
            .map((u) => u.id);
          if (passwordChangedIds.length) {
            await tx.orm.RefreshToken.where((t) =>
              t.userId.in(passwordChangedIds),
            ).delete();
          }
        }
        if (toCreate.length) {
          await tx.orm.User.createAll(toCreate);
        }
      });
      result.created = toCreate.length;
      result.updated = toUpdate.length;
    } catch (e) {
      result.errors.push({
        row: 0,
        message: e instanceof Error ? e.message : 'Failed to import users',
      });
      result.created = 0;
      result.updated = 0;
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
