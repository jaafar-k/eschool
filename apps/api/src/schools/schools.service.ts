import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, sanitizeUser } from '../common/decorators';
import { isAdminRole } from '../common/roles';
import {
  CreateBranchDto,
  SwitchBranchDto,
  UpdateSchoolBrandingDto,
} from './dto';
import { UPLOADS_DIR } from '../attachments/attachments.service';

export const LOGOS_DIR = path.join(UPLOADS_DIR, 'logos');

const ALLOWED_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/svg+xml',
]);

@Injectable()
export class SchoolsService {
  constructor(private prisma: PrismaService) {}

  ensureLogosDir() {
    if (!fs.existsSync(LOGOS_DIR)) {
      fs.mkdirSync(LOGOS_DIR, { recursive: true });
    }
  }

  private async actorSchool(actor: AuthUser) {
    const school = await this.prisma.school.findUnique({
      where: { id: actor.schoolId },
      include: { organization: true },
    });
    if (!school) throw new NotFoundException('School not found');
    return school;
  }

  /** Branches in the caller's organization (not the whole DB). */
  async listBranches(actor: AuthUser) {
    if (!isAdminRole(actor.role)) throw new ForbiddenException();
    const mine = await this.actorSchool(actor);
    const branches = await this.prisma.school.findMany({
      where: { organizationId: mine.organizationId },
      orderBy: [{ area: 'asc' }, { name: 'asc' }],
      include: {
        _count: {
          select: {
            users: true,
            classes: true,
            classGroups: true,
          },
        },
      },
    });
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
    return this.prisma.school.findUniqueOrThrow({
      where: { id: schoolId },
      include: {
        organization: { select: { id: true, name: true } },
      },
    });
  }

  async createBranch(actor: AuthUser, dto: CreateBranchDto) {
    if (actor.role !== Role.ORG_ADMIN) {
      throw new ForbiddenException('Only organization admins can create branches');
    }
    const mine = await this.actorSchool(actor);
    const name = dto.name.trim();
    if (!name) throw new BadRequestException('name required');

    return this.prisma.school.create({
      data: {
        organizationId: mine.organizationId,
        name,
        code: dto.code?.trim() || null,
        area: dto.area?.trim() || null,
        timezone: dto.timezone?.trim() || mine.timezone || 'UTC',
        primaryColor: mine.primaryColor,
        secondaryColor: mine.secondaryColor,
      },
      include: {
        organization: { select: { id: true, name: true } },
      },
    });
  }

  async switchBranch(actor: AuthUser, dto: SwitchBranchDto) {
    if (actor.role !== Role.ORG_ADMIN) {
      throw new ForbiddenException('Only organization admins can switch branches');
    }
    const mine = await this.actorSchool(actor);
    const target = await this.prisma.school.findFirst({
      where: {
        id: dto.schoolId,
        organizationId: mine.organizationId,
      },
    });
    if (!target) throw new NotFoundException('Branch not found in your organization');

    const user = await this.prisma.user.update({
      where: { id: actor.id },
      data: { schoolId: target.id },
    });
    return {
      school: await this.mine(target.id),
      user: sanitizeUser(user),
    };
  }

  updateMine(schoolId: string, dto: UpdateSchoolBrandingDto) {
    return this.prisma.school.update({
      where: { id: schoolId },
      data: {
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
      },
      include: {
        organization: { select: { id: true, name: true } },
      },
    });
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
        'Logo must be an image (png, jpeg, webp, gif, or svg)',
      );
    }
    if (file.size > 2 * 1024 * 1024) {
      throw new BadRequestException('Logo must be 2MB or smaller');
    }

    this.ensureLogosDir();
    const school = await this.prisma.school.findUnique({
      where: { id: actor.schoolId },
    });
    if (!school) throw new NotFoundException('School not found');

    const ext =
      path.extname(file.originalname || '').toLowerCase() ||
      (mime === 'image/png'
        ? '.png'
        : mime === 'image/webp'
          ? '.webp'
          : mime === 'image/gif'
            ? '.gif'
            : mime === 'image/svg+xml'
              ? '.svg'
              : '.jpg');
    const storedName = `${randomUUID()}${ext}`;
    const dest = path.join(LOGOS_DIR, storedName);
    fs.writeFileSync(dest, file.buffer);

    this.tryDeleteManagedLogo(school.logoUrl);

    return this.prisma.school.update({
      where: { id: actor.schoolId },
      data: { logoUrl: this.publicLogoPath(storedName) },
      include: {
        organization: { select: { id: true, name: true } },
      },
    });
  }

  async clearLogo(actor: AuthUser) {
    const school = await this.prisma.school.findUnique({
      where: { id: actor.schoolId },
    });
    if (!school) throw new NotFoundException('School not found');
    this.tryDeleteManagedLogo(school.logoUrl);
    return this.prisma.school.update({
      where: { id: actor.schoolId },
      data: { logoUrl: null },
      include: {
        organization: { select: { id: true, name: true } },
      },
    });
  }
}
