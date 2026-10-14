import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '../prisma/enums.js';
import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { newId } from '../prisma/ids.js';
import { AuthUser, sanitizeUser } from '../common/decorators.js';
import { isAdminRole } from '../common/roles.js';
import {
  CreateBranchDto,
  SwitchBranchDto,
  UpdateSchoolBrandingDto,
} from './dto.js';
import { UPLOADS_DIR } from '../attachments/attachments.service.js';

export const LOGOS_DIR = path.join(UPLOADS_DIR, 'logos');

// No SVG - browsers can execute scripts in SVG (stored XSS via public logo URL).
const ALLOWED_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

@Injectable()
export class SchoolsService {
  constructor(private prisma: PrismaService) {}

  ensureLogosDir() {
    if (!fs.existsSync(LOGOS_DIR)) {
      fs.mkdirSync(LOGOS_DIR, { recursive: true });
    }
  }

  private async schoolWithOrg(id: string) {
    const school = await this.prisma.orm.School.where({ id })
      .include('organization', (o) => o.select('id', 'name'))
      .first();
    if (!school) throw new NotFoundException('School not found');
    return school;
  }

  private async actorSchool(actor: AuthUser) {
    const school = await this.prisma.orm.School.where({ id: actor.schoolId })
      .include('organization')
      .first();
    if (!school) throw new NotFoundException('School not found');
    return school;
  }

  /** Branches in the caller's organization (not the whole DB). */
  async listBranches(actor: AuthUser) {
    if (!isAdminRole(actor.role)) throw new ForbiddenException();
    const mine = await this.actorSchool(actor);
    const rows = await this.prisma.orm.School.where({
      organizationId: mine.organizationId,
    })
      .orderBy([(s) => s.area.asc(), (s) => s.name.asc()])
      .include('users', (u) => u.count())
      .include('classes', (c) => c.count())
      .include('classGroups', (g) => g.count())
      .all();

    // Preserve Prisma 7 `_count` response shape for clients
    const branches = rows.map(
      ({ users, classes, classGroups, ...rest }) => ({
        ...rest,
        _count: { users, classes, classGroups },
      }),
    );

    return {
      organization: {
        id: mine.organization.id,
        name: mine.organization.name,
      },
      activeSchoolId: actor.schoolId,
      branches,
    };
  }

  mine(schoolId: string) {
    return this.schoolWithOrg(schoolId);
  }

  async createBranch(actor: AuthUser, dto: CreateBranchDto) {
    if (actor.role !== Role.ORG_ADMIN) {
      throw new ForbiddenException('Only organization admins can create branches');
    }
    const mine = await this.actorSchool(actor);
    const name = dto.name.trim();
    if (!name) throw new BadRequestException('name required');

    const created = await this.prisma.orm.School.create({
      id: newId(),
      organizationId: mine.organizationId,
      name,
      code: dto.code?.trim() || null,
      area: dto.area?.trim() || null,
      timezone: dto.timezone?.trim() || mine.timezone || 'UTC',
      primaryColor: mine.primaryColor,
      secondaryColor: mine.secondaryColor,
      createdAt: new Date(),
    });
    return this.schoolWithOrg(created.id);
  }

  async switchBranch(actor: AuthUser, dto: SwitchBranchDto) {
    if (actor.role !== Role.ORG_ADMIN) {
      throw new ForbiddenException('Only organization admins can switch branches');
    }
    const mine = await this.actorSchool(actor);
    const target = await this.prisma.orm.School.where({
      id: dto.schoolId,
      organizationId: mine.organizationId,
    }).first();
    if (!target) throw new NotFoundException('Branch not found in your organization');

    const user = await this.prisma.orm.User.where({ id: actor.id }).update({
      schoolId: target.id,
    });
    if (!user) throw new NotFoundException('User not found');
    return {
      school: await this.mine(target.id),
      user: sanitizeUser(user),
    };
  }

  async updateMine(schoolId: string, dto: UpdateSchoolBrandingDto) {
    await this.prisma.orm.School.where({ id: schoolId }).update({
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.timezone !== undefined ? { timezone: dto.timezone } : {}),
      ...(dto.logoUrl !== undefined ? { logoUrl: dto.logoUrl || null } : {}),
      ...(dto.primaryColor !== undefined
        ? { primaryColor: dto.primaryColor || null }
        : {}),
      ...(dto.secondaryColor !== undefined
        ? { secondaryColor: dto.secondaryColor || null }
        : {}),
      ...(dto.code !== undefined ? { code: dto.code || null } : {}),
      ...(dto.area !== undefined ? { area: dto.area || null } : {}),
    });
    return this.schoolWithOrg(schoolId);
  }

  private publicLogoPath(storedName: string) {
    return `/api/v1/public/logos/${storedName}`;
  }

  private tryDeleteManagedLogo(logoUrl: string | null | undefined) {
    if (!logoUrl) return;
    const prefix = '/api/v1/public/logos/';
    if (!logoUrl.startsWith(prefix)) return;
    const name = path.basename(logoUrl.slice(prefix.length));
    if (!name || name.includes('..')) return;
    const filePath = path.join(LOGOS_DIR, name);
    if (fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
      } catch {
        /* ignore */
      }
    }
  }

  async uploadLogo(actor: AuthUser, file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('file required');
    const mime = (file.mimetype || '').toLowerCase();
    if (!ALLOWED_MIME.has(mime)) {
      throw new BadRequestException(
        'Logo must be an image (png, jpeg, webp, or gif)',
      );
    }
    if (file.size > 2 * 1024 * 1024) {
      throw new BadRequestException('Logo must be 2MB or smaller');
    }

    this.ensureLogosDir();
    const school = await this.prisma.orm.School.first({ id: actor.schoolId });
    if (!school) throw new NotFoundException('School not found');

    const ext =
      path.extname(file.originalname || '').toLowerCase() ||
      (mime === 'image/png'
        ? '.png'
        : mime === 'image/webp'
          ? '.webp'
          : mime === 'image/gif'
            ? '.gif'
            : '.jpg');
    const storedName = `${randomUUID()}${ext}`;
    const dest = path.join(LOGOS_DIR, storedName);
    fs.writeFileSync(dest, file.buffer);

    this.tryDeleteManagedLogo(school.logoUrl);

    await this.prisma.orm.School.where({ id: actor.schoolId }).update({
      logoUrl: this.publicLogoPath(storedName),
    });
    return this.schoolWithOrg(actor.schoolId);
  }

  async clearLogo(actor: AuthUser) {
    const school = await this.prisma.orm.School.first({ id: actor.schoolId });
    if (!school) throw new NotFoundException('School not found');
    this.tryDeleteManagedLogo(school.logoUrl);
    await this.prisma.orm.School.where({ id: actor.schoolId }).update({
      logoUrl: null,
    });
    return this.schoolWithOrg(actor.schoolId);
  }
}
