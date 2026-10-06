import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AttachmentTargetType,
  Role,
} from '@prisma/client';
import { isAdminRole } from '../common/roles';
import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/decorators';
import { teacherOwnsClassOrCourse } from '../common/teacher-access';
import { UploadAttachmentDto } from './dto';

export const UPLOADS_DIR = path.join(process.cwd(), 'uploads');

/** Safe docs/images only — no SVG/HTML/JS (XSS) or executables. */
const ALLOWED_ATTACHMENT_MIME = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
]);

const MIME_EXTENSIONS: Record<string, string[]> = {
  'application/pdf': ['.pdf'],
  'image/png': ['.png'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/jpg': ['.jpg', '.jpeg'],
  'image/webp': ['.webp'],
  'image/gif': ['.gif'],
  'text/plain': ['.txt', '.text', '.csv', '.md'],
  'application/msword': ['.doc'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': [
    '.docx',
  ],
  'application/vnd.ms-excel': ['.xls'],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': [
    '.xlsx',
  ],
  'application/vnd.ms-powerpoint': ['.ppt'],
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': [
    '.pptx',
  ],
};

const DANGEROUS_EXT = new Set([
  '.svg',
  '.html',
  '.htm',
  '.js',
  '.mjs',
  '.cjs',
  '.exe',
  '.bat',
  '.cmd',
  '.ps1',
  '.sh',
  '.php',
  '.wasm',
]);

@Injectable()
export class AttachmentsService {
  constructor(private prisma: PrismaService) {}

  ensureUploadsDir() {
    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }
  }

  private authorSelect = {
    id: true,
    firstName: true,
    lastName: true,
    role: true,
  } as const;

  async list(
    targetType: AttachmentTargetType,
    targetId: string,
    actor: AuthUser,
  ) {
    await this.assertCanView(targetType, targetId, actor);
    return this.prisma.attachment.findMany({
      where: { targetType, targetId, deletedAt: null },
      include: { uploader: { select: this.authorSelect } },
      orderBy: { createdAt: 'asc' },
    });
  }

  /** Reject dangerous / spoofed uploads before writing to disk. */
  assertSafeUpload(file: Express.Multer.File) {
    const mime = (file.mimetype || '').toLowerCase().trim();
    if (!mime || !ALLOWED_ATTACHMENT_MIME.has(mime)) {
      throw new BadRequestException(
        'File type not allowed. Use PDF, images (png/jpeg/webp/gif), text, or Office documents.',
      );
    }
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ext && DANGEROUS_EXT.has(ext)) {
      throw new BadRequestException('File extension not allowed');
    }
    const expected = MIME_EXTENSIONS[mime];
    if (ext && expected && !expected.includes(ext)) {
      throw new BadRequestException('File extension does not match content type');
    }
  }

  async upload(
    dto: UploadAttachmentDto,
    file: Express.Multer.File,
    actor: AuthUser,
  ) {
    if (!file) throw new ForbiddenException('File required');
    this.assertSafeUpload(file);
    this.ensureUploadsDir();

    let targetType = dto.targetType;
    let targetId = dto.targetId;

    if (targetType === AttachmentTargetType.SUBMISSION) {
      targetId = await this.resolveSubmissionTarget(dto, actor);
    } else {
      if (!targetId) throw new ForbiddenException('targetId required');
      await this.assertCanUpload(targetType, targetId, actor);
    }

    const ext = path.extname(file.originalname) || '';
    const storedName = `${randomUUID()}${ext}`;
    const dest = path.join(UPLOADS_DIR, storedName);
    fs.writeFileSync(dest, file.buffer);

    return this.prisma.attachment.create({
      data: {
        targetType,
        targetId: targetId!,
        filename: file.originalname || storedName,
        storedName,
        mimeType: file.mimetype || 'application/octet-stream',
        size: file.size,
        uploaderId: actor.id,
      },
      include: { uploader: { select: this.authorSelect } },
    });
  }

  async download(id: string, actor: AuthUser) {
    const att = await this.prisma.attachment.findFirst({
      where: { id, deletedAt: null },
    });
    if (!att) throw new NotFoundException('Attachment not found');
    await this.assertCanView(att.targetType, att.targetId, actor);
    const filePath = path.join(UPLOADS_DIR, att.storedName);
    if (!fs.existsSync(filePath)) {
      throw new NotFoundException('File missing on disk');
    }
    return { attachment: att, filePath };
  }

  async remove(id: string, actor: AuthUser) {
    const att = await this.prisma.attachment.findFirst({
      where: { id, deletedAt: null },
    });
    if (!att) throw new NotFoundException('Attachment not found');
    await this.assertCanDelete(att, actor);

    const filePath = path.join(UPLOADS_DIR, att.storedName);
    if (fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
      } catch {
        // soft-delete DB row even if unlink fails
      }
    }

    return this.prisma.attachment.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  /** Resolve classId for an attachment/comment target (for membership checks). */
  async resolveClassId(
    targetType: string,
    targetId: string,
  ): Promise<string | null> {
    if (targetType === 'LESSON') {
      const lesson = await this.prisma.lesson.findFirst({
        where: { id: targetId },
        include: { chapter: { include: { course: true } } },
      });
      return lesson?.chapter.course.classId ?? null;
    }
    if (targetType === 'ASSIGNMENT') {
      const a = await this.prisma.assignment.findFirst({
        where: { id: targetId },
      });
      return a?.classId ?? null;
    }
    if (targetType === 'CHAPTER') {
      const ch = await this.prisma.chapter.findFirst({
        where: { id: targetId },
        include: { course: true },
      });
      return ch?.course.classId ?? null;
    }
    if (targetType === 'SUBMISSION') {
      const completion = await this.prisma.assignmentCompletion.findFirst({
        where: { id: targetId },
        include: { assignment: true },
      });
      return completion?.assignment.classId ?? null;
    }
    if (targetType === 'STEP') {
      const step = await this.prisma.assignmentStep.findFirst({
        where: { id: targetId },
        include: { assignment: true },
      });
      return step?.assignment.classId ?? null;
    }
    return null;
  }

  private async resolveSubmissionTarget(
    dto: UploadAttachmentDto,
    actor: AuthUser,
  ) {
    const assignmentId = dto.assignmentId || dto.targetId;
    if (!assignmentId) {
      throw new ForbiddenException('assignmentId required for submissions');
    }
    const assignment = await this.prisma.assignment.findFirst({
      where: { id: assignmentId, class: { schoolId: actor.schoolId } },
    });
    if (!assignment) throw new NotFoundException('Assignment not found');

    let studentId = dto.studentId;
    if (actor.role === Role.STUDENT) {
      studentId = actor.id;
      await this.assertEnrolled(actor.id, assignment.classId);
    } else if (actor.role === Role.PARENT) {
      if (!dto.studentId) throw new ForbiddenException('studentId required');
      const link = await this.prisma.parentLink.findUnique({
        where: {
          parentId_childId: { parentId: actor.id, childId: dto.studentId },
        },
      });
      if (!link) throw new ForbiddenException('Not your child');
      studentId = dto.studentId;
      await this.assertEnrolled(studentId, assignment.classId);
    } else if (actor.role === Role.TEACHER || isAdminRole(actor.role)) {
      if (!dto.studentId) throw new ForbiddenException('studentId required');
      if (actor.role === Role.TEACHER) {
        const cls = await this.prisma.classRoom.findFirst({
          where: {
            id: assignment.classId,
            schoolId: actor.schoolId,
            ...teacherOwnsClassOrCourse(actor.id),
          },
        });
        if (!cls) throw new ForbiddenException('Not your class');
      }
      studentId = dto.studentId;
    } else {
      throw new ForbiddenException();
    }

    const completion = await this.prisma.assignmentCompletion.upsert({
      where: {
        assignmentId_studentId: {
          assignmentId: assignment.id,
          studentId: studentId!,
        },
      },
      create: {
        assignmentId: assignment.id,
        studentId: studentId!,
        done: false,
      },
      update: {},
    });
    return completion.id;
  }

  private async assertCanUpload(
    targetType: AttachmentTargetType,
    targetId: string,
    actor: AuthUser,
  ) {
    if (
      targetType !== AttachmentTargetType.LESSON &&
      targetType !== AttachmentTargetType.ASSIGNMENT &&
      targetType !== AttachmentTargetType.STEP
    ) {
      throw new ForbiddenException('Invalid upload target');
    }
    if (!isAdminRole(actor.role) && actor.role !== Role.TEACHER) {
      throw new ForbiddenException('Only teachers can attach materials');
    }
    if (targetType === AttachmentTargetType.LESSON) {
      await this.assertCanEditLesson(targetId, actor);
    } else if (targetType === AttachmentTargetType.STEP) {
      await this.assertCanEditStep(targetId, actor);
    } else {
      await this.assertCanEditAssignment(targetId, actor);
    }
  }

  private async assertCanEditStep(stepId: string, actor: AuthUser) {
    const step = await this.prisma.assignmentStep.findFirst({
      where: { id: stepId },
      include: { assignment: true },
    });
    if (!step) throw new NotFoundException('Step not found');
    await this.assertCanEditAssignment(step.assignmentId, actor);
  }

  private async assertCanView(
    targetType: AttachmentTargetType,
    targetId: string,
    actor: AuthUser,
  ) {
    if (targetType === AttachmentTargetType.SUBMISSION) {
      const completion = await this.prisma.assignmentCompletion.findFirst({
        where: { id: targetId },
        include: { assignment: { include: { class: true } } },
      });
      if (!completion || completion.assignment.class.schoolId !== actor.schoolId) {
        throw new NotFoundException('Submission not found');
      }
      if (actor.role === Role.STUDENT) {
        if (completion.studentId !== actor.id) {
          throw new ForbiddenException();
        }
        return;
      }
      if (actor.role === Role.PARENT) {
        const link = await this.prisma.parentLink.findUnique({
          where: {
            parentId_childId: {
              parentId: actor.id,
              childId: completion.studentId,
            },
          },
        });
        if (!link) throw new ForbiddenException();
        return;
      }
      if (actor.role === Role.TEACHER) {
        const cls = await this.prisma.classRoom.findFirst({
          where: {
            id: completion.assignment.classId,
            schoolId: actor.schoolId,
            ...teacherOwnsClassOrCourse(actor.id),
          },
        });
        if (!cls) throw new ForbiddenException();
        return;
      }
      return; // ADMIN
    }

    const classId = await this.resolveClassId(targetType, targetId);
    if (!classId) throw new NotFoundException('Target not found');
    await this.assertClassAccess(classId, actor);
  }

  private async assertCanDelete(
    att: { uploaderId: string; targetType: AttachmentTargetType; targetId: string },
    actor: AuthUser,
  ) {
    // Admins may only mutate attachments in their own school
    if (isAdminRole(actor.role)) {
      await this.assertCanView(att.targetType, att.targetId, actor);
      return;
    }
    if (att.uploaderId === actor.id) return;

    if (
      att.targetType === AttachmentTargetType.LESSON ||
      att.targetType === AttachmentTargetType.ASSIGNMENT ||
      att.targetType === AttachmentTargetType.STEP
    ) {
      if (actor.role === Role.TEACHER) {
        if (att.targetType === AttachmentTargetType.LESSON) {
          await this.assertCanEditLesson(att.targetId, actor);
          return;
        }
        if (att.targetType === AttachmentTargetType.STEP) {
          await this.assertCanEditStep(att.targetId, actor);
          return;
        }
        await this.assertCanEditAssignment(att.targetId, actor);
        return;
      }
    }

    if (att.targetType === AttachmentTargetType.SUBMISSION) {
      // Teacher can remove student submission files on their class
      if (actor.role === Role.TEACHER) {
        await this.assertCanView(att.targetType, att.targetId, actor);
        return;
      }
    }

    throw new ForbiddenException();
  }

  private async assertCanEditLesson(lessonId: string, actor: AuthUser) {
    const lesson = await this.prisma.lesson.findFirst({
      where: {
        id: lessonId,
        chapter: { course: { class: { schoolId: actor.schoolId } } },
      },
      include: { chapter: { include: { course: true } } },
    });
    if (!lesson) throw new NotFoundException('Lesson not found');
    if (
      actor.role === Role.TEACHER &&
      lesson.chapter.course.teacherId !== actor.id
    ) {
      throw new ForbiddenException('Not your course');
    }
  }

  private async assertCanEditAssignment(assignmentId: string, actor: AuthUser) {
    const a = await this.prisma.assignment.findFirst({
      where: { id: assignmentId, class: { schoolId: actor.schoolId } },
    });
    if (!a) throw new NotFoundException('Assignment not found');
    if (actor.role === Role.TEACHER) {
      const cls = await this.prisma.classRoom.findFirst({
        where: {
          id: a.classId,
          schoolId: actor.schoolId,
          ...teacherOwnsClassOrCourse(actor.id),
        },
      });
      if (!cls) throw new ForbiddenException('Not your class');
    }
  }

  private async assertClassAccess(classId: string, actor: AuthUser) {
    const cls = await this.prisma.classRoom.findFirst({
      where: { id: classId, schoolId: actor.schoolId },
    });
    if (!cls) throw new NotFoundException('Class not found');

    if (isAdminRole(actor.role)) return;
    if (actor.role === Role.TEACHER) {
      const owned = await this.prisma.classRoom.findFirst({
        where: {
          id: classId,
          schoolId: actor.schoolId,
          ...teacherOwnsClassOrCourse(actor.id),
        },
      });
      if (!owned) throw new ForbiddenException();
      return;
    }
    if (actor.role === Role.STUDENT) {
      await this.assertEnrolled(actor.id, classId);
      return;
    }
    if (actor.role === Role.PARENT) {
      const links = await this.prisma.parentLink.findMany({
        where: { parentId: actor.id },
        select: { childId: true },
      });
      const childIds = links.map((l) => l.childId);
      const enrollment = await this.prisma.enrollment.findFirst({
        where: { classId, studentId: { in: childIds } },
      });
      if (!enrollment) throw new ForbiddenException();
      return;
    }
    throw new ForbiddenException();
  }

  private async assertEnrolled(studentId: string, classId: string) {
    const e = await this.prisma.enrollment.findUnique({
      where: { classId_studentId: { classId, studentId } },
    });
    if (!e) throw new ForbiddenException('Not enrolled');
  }
}
