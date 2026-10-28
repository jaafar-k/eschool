import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, or } from '@prisma/orm-sqlite/orm-client';
import {
  AttachmentTargetType,
  Role,
} from '../prisma/enums.js';
import { isAdminRole } from '../common/roles.js';
import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { newId } from '../prisma/ids.js';
import { asIntBool } from '../prisma/dates.js';
import { classIdsForSchool } from '../prisma/query-helpers.js';
import { AuthUser } from '../common/decorators.js';
import { UploadAttachmentDto } from './dto.js';
import { uploadsDir } from '../paths.js';

export const UPLOADS_DIR = uploadsDir();

/** Safe docs/images/video only - no SVG/HTML/JS (XSS) or executables. */
const ALLOWED_ATTACHMENT_MIME = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/webm',
  'video/quicktime',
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
  'video/mp4': ['.mp4'],
  'video/webm': ['.webm'],
  'video/quicktime': ['.mov'],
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

const authorFields = ['id', 'firstName', 'lastName', 'role'] as const;

@Injectable()
export class AttachmentsService {
  constructor(private prisma: PrismaService) {}

  ensureUploadsDir() {
    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }
  }

  async list(
    targetType: AttachmentTargetType,
    targetId: string,
    actor: AuthUser,
    opts?: { limit?: number; offset?: number },
  ) {
    const limit = Math.min(Math.max(opts?.limit ?? 50, 1), 100);
    const offset = Math.max(opts?.offset ?? 0, 0);
    await this.assertCanView(targetType, targetId, actor);
    const q = this.prisma.orm.Attachment.where({
      targetType,
      targetId,
    }).where((a) => a.deletedAt.isNull());
    const listQ = q
      .include('uploader', (u) => u.select(...authorFields))
      .orderBy((a) => a.createdAt.asc());
    const [countRow, attachments] = await Promise.all([
      q.aggregate((a) => ({ n: a.count() })),
      listQ.limit(limit).offset(offset).all(),
    ]);
    const total = countRow.n;
    return {
      attachments,
      total,
      hasMore: offset + attachments.length < total,
      limit,
      offset,
    };
  }

  /** Reject dangerous / spoofed uploads before writing to disk. */
  assertSafeUpload(file: Express.Multer.File) {
    const mime = (file.mimetype || '').toLowerCase().trim();
    if (!mime || !ALLOWED_ATTACHMENT_MIME.has(mime)) {
      throw new BadRequestException(
        'File type not allowed. Use PDF, images (png/jpeg/webp/gif), video (mp4/webm/mov), text, or Office documents.',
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

    const created = await this.prisma.orm.Attachment.create({
      id: newId(),
      targetType,
      targetId: targetId!,
      filename: file.originalname || storedName,
      storedName,
      mimeType: file.mimetype || 'application/octet-stream',
      size: file.size,
      uploaderId: actor.id,
    });
    const row = await this.prisma.orm.Attachment.where({ id: created.id })
      .include('uploader', (u) => u.select(...authorFields))
      .first();
    if (!row) throw new NotFoundException('Attachment not found');
    return row;
  }

  async download(id: string, actor: AuthUser) {
    const att = await this.prisma.orm.Attachment.where({ id })
      .where((a) => a.deletedAt.isNull())
      .first();
    if (!att) throw new NotFoundException('Attachment not found');
    await this.assertCanView(
      att.targetType as AttachmentTargetType,
      att.targetId,
      actor,
    );
    const filePath = path.join(UPLOADS_DIR, att.storedName);
    if (!fs.existsSync(filePath)) {
      throw new NotFoundException('File missing on disk');
    }
    return { attachment: att, filePath };
  }

  async remove(id: string, actor: AuthUser) {
    const att = await this.prisma.orm.Attachment.where({ id })
      .where((a) => a.deletedAt.isNull())
      .first();
    if (!att) throw new NotFoundException('Attachment not found');
    await this.assertCanDelete(
      {
        uploaderId: att.uploaderId,
        targetType: att.targetType as AttachmentTargetType,
        targetId: att.targetId,
      },
      actor,
    );

    const filePath = path.join(UPLOADS_DIR, att.storedName);
    if (fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
      } catch {
        // soft-delete DB row even if unlink fails
      }
    }

    return this.prisma.orm.Attachment.where({ id }).update({
      deletedAt: new Date(),
    });
  }

  /**
   * Resolve all classIds behind an attachment/comment target (for membership checks).
   * A LESSON/CHAPTER target may resolve to several classIds - one per section course the
   * shared chapter is linked to - so callers must grant access if ANY of them match.
   */
  async resolveClassIds(
    targetType: string,
    targetId: string,
  ): Promise<string[]> {
    if (targetType === 'LESSON') {
      const lesson = await this.prisma.orm.Lesson.where({ id: targetId })
        .include('chapter', (ch) =>
          ch.include('courseLinks', (cl) =>
            cl.include('course', (c) => c.include('class')),
          ),
        )
        .first();
      const links = lesson?.chapter?.courseLinks ?? [];
      return [
        ...new Set(
          links
            .filter(
              (l) =>
                l.course &&
                !l.course.deletedAt &&
                !l.course.class?.deletedAt,
            )
            .map((l) => l.course!.classId),
        ),
      ];
    }
    if (targetType === 'ASSIGNMENT') {
      const a = await this.prisma.orm.Assignment.where({
        id: targetId,
      })
        .where((asg) => asg.deletedAt.isNull())
        .first();
      return a ? [a.classId] : [];
    }
    if (targetType === 'CHAPTER') {
      const ch = await this.prisma.orm.Chapter.where({ id: targetId })
        .include('courseLinks', (cl) =>
          cl.include('course', (c) => c.include('class')),
        )
        .first();
      const links = ch?.courseLinks ?? [];
      return [
        ...new Set(
          links
            .filter(
              (l) =>
                l.course &&
                !l.course.deletedAt &&
                !l.course.class?.deletedAt,
            )
            .map((l) => l.course!.classId),
        ),
      ];
    }
    if (targetType === 'SUBMISSION') {
      const completion = await this.prisma.orm.AssignmentCompletion.where({
        id: targetId,
      })
        .include('assignment')
        .first();
      if (!completion?.assignment || completion.assignment.deletedAt) {
        return [];
      }
      return [completion.assignment.classId];
    }
    if (targetType === 'STEP') {
      const step = await this.prisma.orm.AssignmentStep.where({
        id: targetId,
      })
        .include('assignment')
        .first();
      if (!step?.assignment || step.assignment.deletedAt) return [];
      return [step.assignment.classId];
    }
    return [];
  }

  private async resolveSubmissionTarget(
    dto: UploadAttachmentDto,
    actor: AuthUser,
  ) {
    const assignmentId = dto.assignmentId || dto.targetId;
    if (!assignmentId) {
      throw new ForbiddenException('assignmentId required for submissions');
    }
    const schoolClassIds = await classIdsForSchool(this.prisma, actor.schoolId);
    if (schoolClassIds.length === 0) {
      throw new NotFoundException('Assignment not found');
    }
    const assignment = await this.prisma.orm.Assignment.where({
      id: assignmentId,
    })
      .where((a) => a.classId.in(schoolClassIds))
      .where((a) => a.deletedAt.isNull())
      .first();
    if (!assignment) throw new NotFoundException('Assignment not found');

    let studentId = dto.studentId;
    if (actor.role === Role.STUDENT) {
      studentId = actor.id;
      await this.assertEnrolled(actor.id, assignment.classId);
    } else if (actor.role === Role.PARENT) {
      if (!dto.studentId) throw new ForbiddenException('studentId required');
      const link = await this.prisma.orm.ParentLink.where({
        parentId: actor.id,
        childId: dto.studentId,
      }).first();
      if (!link) throw new ForbiddenException('Not your child');
      studentId = dto.studentId;
      await this.assertEnrolled(studentId, assignment.classId);
    } else if (actor.role === Role.TEACHER || isAdminRole(actor.role)) {
      if (!dto.studentId) throw new ForbiddenException('studentId required');
      if (actor.role === Role.TEACHER) {
        const cls = await this.prisma.orm.ClassRoom.where({
          id: assignment.classId,
          schoolId: actor.schoolId,
        })
          .where((c) => c.deletedAt.isNull())
          .where((c) =>
            or(
              c.teacherId.eq(actor.id),
              c.courses.some((course) =>
                and(course.teacherId.eq(actor.id), course.deletedAt.isNull()),
              ),
            ),
          )
          .first();
        if (!cls) throw new ForbiddenException('Not your class');
      }
      studentId = dto.studentId;
    } else {
      throw new ForbiddenException();
    }

    // Upsert avoids unique([assignmentId, studentId]) races on concurrent first uploads
    const completion = await this.prisma.orm.AssignmentCompletion.where({
      assignmentId: assignment.id,
      studentId: studentId!,
    }).upsert({
      create: {
        id: newId(),
        assignmentId: assignment.id,
        studentId: studentId!,
        done: asIntBool(false),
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
    const step = await this.prisma.orm.AssignmentStep.where({ id: stepId })
      .include('assignment')
      .first();
    if (!step) throw new NotFoundException('Step not found');
    await this.assertCanEditAssignment(step.assignmentId, actor);
  }

  private async assertCanView(
    targetType: AttachmentTargetType,
    targetId: string,
    actor: AuthUser,
  ) {
    if (targetType === AttachmentTargetType.SUBMISSION) {
      const completion = await this.prisma.orm.AssignmentCompletion.where({
        id: targetId,
      })
        .include('assignment', (a) => a.include('class'))
        .first();
      if (
        !completion ||
        !completion.assignment ||
        completion.assignment.deletedAt ||
        !completion.assignment.class ||
        completion.assignment.class.deletedAt ||
        completion.assignment.class.schoolId !== actor.schoolId
      ) {
        throw new NotFoundException('Submission not found');
      }
      if (actor.role === Role.STUDENT) {
        if (completion.studentId !== actor.id) {
          throw new ForbiddenException();
        }
        return;
      }
      if (actor.role === Role.PARENT) {
        const link = await this.prisma.orm.ParentLink.where({
          parentId: actor.id,
          childId: completion.studentId,
        }).first();
        if (!link) throw new ForbiddenException();
        return;
      }
      if (actor.role === Role.TEACHER) {
        const cls = await this.prisma.orm.ClassRoom.where({
          id: completion.assignment.classId,
          schoolId: actor.schoolId,
        })
          .where((c) => c.deletedAt.isNull())
          .where((c) =>
            or(
              c.teacherId.eq(actor.id),
              c.courses.some((course) =>
                and(course.teacherId.eq(actor.id), course.deletedAt.isNull()),
              ),
            ),
          )
          .first();
        if (!cls) throw new ForbiddenException();
        return;
      }
      return; // ADMIN
    }

    const classIds = await this.resolveClassIds(targetType, targetId);
    if (!classIds.length) throw new NotFoundException('Target not found');
    await this.assertClassAccess(classIds, actor);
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

  /** Authorize via ANY of the lesson's chapter's linked courses (shared-chapter aware). */
  private async assertCanEditLesson(lessonId: string, actor: AuthUser) {
    const lesson = await this.prisma.orm.Lesson.where({ id: lessonId })
      .include('chapter', (ch) =>
        ch.include('courseLinks', (cl) =>
          cl.include('course', (c) => c.include('class')),
        ),
      )
      .first();
    if (!lesson?.chapter) throw new NotFoundException('Lesson not found');

    const links = (lesson.chapter.courseLinks ?? []).filter(
      (l) =>
        l.course?.class &&
        !l.course.deletedAt &&
        !l.course.class.deletedAt &&
        l.course.class.schoolId === actor.schoolId,
    );
    if (!links.length) throw new NotFoundException('Lesson not found');

    if (actor.role === Role.TEACHER) {
      const owns = links.some((l) => l.course!.teacherId === actor.id);
      if (!owns) throw new ForbiddenException('Not your course');
    }
  }

  private async assertCanEditAssignment(assignmentId: string, actor: AuthUser) {
    const schoolClassIds = await classIdsForSchool(this.prisma, actor.schoolId);
    if (schoolClassIds.length === 0) {
      throw new NotFoundException('Assignment not found');
    }
    const a = await this.prisma.orm.Assignment.where({ id: assignmentId })
      .where((asg) => asg.classId.in(schoolClassIds))
      .where((asg) => asg.deletedAt.isNull())
      .first();
    if (!a) throw new NotFoundException('Assignment not found');
    if (actor.role === Role.TEACHER) {
      const cls = await this.prisma.orm.ClassRoom.where({
        id: a.classId,
        schoolId: actor.schoolId,
      })
        .where((c) => c.deletedAt.isNull())
        .where((c) =>
          or(
            c.teacherId.eq(actor.id),
            c.courses.some((course) =>
              and(course.teacherId.eq(actor.id), course.deletedAt.isNull()),
            ),
          ),
        )
        .first();
      if (!cls) throw new ForbiddenException('Not your class');
    }
  }

  /** Grant access if ANY of the given classIds (e.g. sections sharing a chapter) match. */
  private async assertClassAccess(classIds: string[], actor: AuthUser) {
    const anyInSchool = await this.prisma.orm.ClassRoom.where((c) =>
      c.id.in(classIds),
    )
      .where({ schoolId: actor.schoolId })
      .where((c) => c.deletedAt.isNull())
      .first();
    if (!anyInSchool) throw new NotFoundException('Class not found');

    if (isAdminRole(actor.role)) return;
    if (actor.role === Role.TEACHER) {
      const owned = await this.prisma.orm.ClassRoom.where((c) =>
        c.id.in(classIds),
      )
        .where({ schoolId: actor.schoolId })
        .where((c) => c.deletedAt.isNull())
        .where((c) =>
          or(
            c.teacherId.eq(actor.id),
            c.courses.some((course) =>
              and(course.teacherId.eq(actor.id), course.deletedAt.isNull()),
            ),
          ),
        )
        .first();
      if (!owned) throw new ForbiddenException();
      return;
    }
    if (actor.role === Role.STUDENT) {
      const enrolled = await this.prisma.orm.Enrollment.where({
        studentId: actor.id,
      })
        .where((e) => e.classId.in(classIds))
        .first();
      if (!enrolled) throw new ForbiddenException('Not enrolled');
      return;
    }
    if (actor.role === Role.PARENT) {
      const links = await this.prisma.orm.ParentLink.where({
        parentId: actor.id,
      })
        .select('childId')
        .all();
      const childIds = links.map((l) => l.childId);
      const enrollment = await this.prisma.orm.Enrollment.where((e) =>
        e.classId.in(classIds),
      )
        .where((e) => e.studentId.in(childIds.length ? childIds : ['__none__']))
        .first();
      if (!enrollment) throw new ForbiddenException();
      return;
    }
    throw new ForbiddenException();
  }

  private async assertEnrolled(studentId: string, classId: string) {
    const e = await this.prisma.orm.Enrollment.where({
      classId,
      studentId,
    }).first();
    if (!e) throw new ForbiddenException('Not enrolled');
  }
}
