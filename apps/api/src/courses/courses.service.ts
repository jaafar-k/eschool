import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { or } from '@prisma/orm-sqlite/orm-client';
import { AttachmentTargetType, Role } from '../prisma/enums.js';
import { isAdminRole } from '../common/roles.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { newId } from '../prisma/ids.js';
import { AuthUser } from '../common/decorators.js';
import { teacherOwnsClassRoom, assertSchoolTeacher } from '../common/teacher-access.js';
import {
  classIdsForSchool,
  classIdsForStudent as activeClassIdsForStudent,
} from '../prisma/query-helpers.js';
import { fromIntBool } from '../prisma/dates.js';
import {
  CourseQueryDto,
  CreateChapterDto,
  CreateCourseDto,
  CreateLessonDto,
  UpdateChapterDto,
  UpdateCourseDto,
  UpdateLessonDto,
} from './dto.js';

/** Cap unfinished assignment rows assembled for a student/parent course page. */
const UNFINISHED_ASSEMBLE_CAP = 200;
/** Preview tiles per course on the list (detail loads the rest via getOne). */
const UNFINISHED_PREVIEW_PER_COURSE = 5;

type SiblingCourseRow = { id: string; classId: string; label: string };

@Injectable()
export class CoursesService {
  constructor(private prisma: PrismaService) {}

  private async resolveStudentId(actor: AuthUser, childId?: string) {
    if (actor.role === Role.STUDENT) return actor.id;
    if (actor.role === Role.PARENT) {
      if (!childId) throw new ForbiddenException('childId required');
      const link = await this.prisma.orm.ParentLink.where({
        parentId: actor.id,
        childId,
      }).first();
      if (!link) throw new ForbiddenException('Not your child');
      return childId;
    }
    return null;
  }

  private async classIdsForStudent(studentId: string) {
    return activeClassIdsForStudent(this.prisma, studentId);
  }

  private async schoolClassIds(schoolId: string) {
    return classIdsForSchool(this.prisma, schoolId);
  }

  async list(query: CourseQueryDto, actor: AuthUser) {
    let studentScopedIds: string[] | null = null;
    if (actor.role === Role.STUDENT || actor.role === Role.PARENT) {
      const studentId = await this.resolveStudentId(actor, query.childId);
      const classIds = await this.classIdsForStudent(studentId!);
      studentScopedIds = classIds.length ? classIds : ['__none__'];
    }

    let q = this.prisma.orm.Course.where((c) => c.deletedAt.isNull());

    if (studentScopedIds) {
      const ids = studentScopedIds;
      q = q.where((c) => c.classId.in(ids));
    } else if (actor.role === Role.TEACHER) {
      // Only courses this teacher teaches - not every course in a shared section.
      q = q.where((c) => c.teacherId.eq(actor.id));
    } else {
      const ids = await this.schoolClassIds(actor.schoolId);
      q = q.where((c) => c.classId.in(ids.length ? ids : ['__none__']));
    }

    const search = query.q?.trim();
    if (search) {
      const like = `%${search}%`;
      q = q.where((c) =>
        or(
          c.name.like(like),
          c.description.like(like),
          c.class.some((cl) => cl.name.like(like)),
        ),
      );
    }

    const limit = Math.min(Math.max(query.limit ?? 50, 1), 100);
    const offset = Math.max(query.offset ?? 0, 0);
    const desc = query.dir === 'desc';
    const sort = query.sort ?? 'name';

    let listQ = q
      .include('teacher', (t) => t.select('id', 'firstName', 'lastName'))
      .include('class', (cl) =>
        cl
          .select('id', 'name', 'sectionCode')
          .include('group', (g) => g.select('id', 'name')),
      )
      .include('chapterLinks', (cl) => cl.count());

    if (sort === 'class') {
      listQ = listQ.orderBy([
        (c) => (desc ? c.class.name.desc() : c.class.name.asc()),
        (c) => c.name.asc(),
      ]);
    } else {
      listQ = listQ.orderBy([
        (c) => (desc ? c.name.desc() : c.name.asc()),
        (c) => c.class.name.asc(),
      ]);
    }

    const [countRow, courses] = await Promise.all([
      q.aggregate((a) => ({ n: a.count() })),
      listQ.limit(limit).offset(offset).all(),
    ]);

    const mapped = courses.map(({ chapterLinks, ...rest }) => ({
      ...rest,
      _count: { chapters: chapterLinks },
    }));
    const total = countRow.n;

    if (actor.role !== Role.STUDENT && actor.role !== Role.PARENT) {
      return {
        courses: mapped,
        total,
        hasMore: offset + mapped.length < total,
        limit,
        offset,
      };
    }

    const studentId = await this.resolveStudentId(actor, query.childId);
    const classIds = [...new Set(mapped.map((c) => c.classId))];
    const today = new Date(
      Date.UTC(
        new Date().getUTCFullYear(),
        new Date().getUTCMonth(),
        new Date().getUTCDate(),
      ),
    );
    // Page-scoped only - never dump every upcoming assignment school-wide
    const assignments = classIds.length
      ? await this.prisma.orm.Assignment.where((a) => a.classId.in(classIds))
          .where((a) => a.deletedAt.isNull())
          .where((a) => a.dueAt.gte(today))
          .include('completions', (c) =>
            c.where({ studentId: studentId! }).select('done'),
          )
          .orderBy((a) => a.dueAt.asc())
          .limit(UNFINISHED_ASSEMBLE_CAP)
          .all()
      : [];

    const withUnfinished = mapped.map((c) => {
      const unfinished = assignments.filter(
        (a) =>
          a.classId === c.classId &&
          a.subject === c.name &&
          !(fromIntBool(a.completions[0]?.done) ?? false),
      );
      const preview = unfinished.slice(0, UNFINISHED_PREVIEW_PER_COURSE);
      return {
        ...c,
        unfinishedCount: unfinished.length,
        unfinishedAssignments: preview.map((a) => ({
          id: a.id,
          title: a.title,
          type: a.type,
          subject: a.subject,
          dueAt: a.dueAt,
          done: false,
        })),
      };
    });

    return {
      courses: withUnfinished,
      total,
      hasMore: offset + withUnfinished.length < total,
      limit,
      offset,
    };
  }

  async getOne(id: string, actor: AuthUser, childId?: string) {
    const schoolIds = await this.schoolClassIds(actor.schoolId);
    const course = await this.prisma.orm.Course.where({ id })
      .where((c) => c.deletedAt.isNull())
      .where((c) => c.classId.in(schoolIds.length ? schoolIds : ['__none__']))
      .include('teacher', (t) => t.select('id', 'firstName', 'lastName'))
      .include('class', (cl) =>
        cl
          .select('id', 'name', 'groupId')
          .include('group', (g) => g.select('id', 'name')),
      )
      .include('chapterLinks', (cl) =>
        cl.include('chapter', (ch) =>
          ch.include('lessons', (l) => l.orderBy((x) => x.sortOrder.asc())),
        ),
      )
      .first();
    if (!course) throw new NotFoundException('Course not found');

    if (actor.role === Role.STUDENT || actor.role === Role.PARENT) {
      const studentId = await this.resolveStudentId(actor, childId);
      const classIds = await this.classIdsForStudent(studentId!);
      if (!classIds.includes(course.classId)) {
        throw new ForbiddenException('Not enrolled in this course');
      }
    } else if (actor.role === Role.TEACHER) {
      if (course.teacherId !== actor.id) {
        const homeroom = await this.prisma.orm.ClassRoom.where({
          id: course.classId,
          schoolId: actor.schoolId,
          teacherId: actor.id,
        })
          .where((r) => r.deletedAt.isNull())
          .select('id')
          .first();
        if (!homeroom) throw new ForbiddenException('Not your course');
      }
    }

    // Shared chapters: dedupe (ChapterCourse is unique on [chapterId, courseId], so each
    // chapter appears at most once in this course's chapterLinks) and enrich with the full
    // set of section courses each chapter is linked to (for the section picker UI).
    const chapterRows = course.chapterLinks
      .map((cl) => cl.chapter)
      .filter((ch): ch is NonNullable<typeof ch> => !!ch)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    const chapterIds = chapterRows.map((ch) => ch.id);
    const allLinks = chapterIds.length
      ? await this.prisma.orm.ChapterCourse.where((cl) =>
          cl.chapterId.in(chapterIds),
        )
          .include('course', (c) =>
            c
              .select('id', 'classId')
              .include('class', (cls) =>
                cls
                  .select('id', 'name')
                  .include('group', (g) => g.select('id', 'name')),
              ),
          )
          .all()
      : [];
    const linksByChapter = new Map<string, typeof allLinks>();
    for (const l of allLinks) {
      const arr = linksByChapter.get(l.chapterId);
      if (arr) arr.push(l);
      else linksByChapter.set(l.chapterId, [l]);
    }

    const lessonIds = chapterRows.flatMap((ch) =>
      (ch.lessons ?? []).map((l) => l.id),
    );
    const videoLessonIds = new Set<string>();
    if (lessonIds.length) {
      const atts = await this.prisma.orm.Attachment.where({
        targetType: AttachmentTargetType.LESSON,
      })
        .where((a) => a.targetId.in(lessonIds))
        .where((a) => a.deletedAt.isNull())
        .select('targetId', 'mimeType')
        .all();
      for (const a of atts) {
        if (
          typeof a.mimeType === 'string' &&
          a.mimeType.startsWith('video/')
        ) {
          videoLessonIds.add(a.targetId);
        }
      }
    }

    const chapters = chapterRows.map((ch) => {
      const links = linksByChapter.get(ch.id) ?? [];
      const sectionCourseIds = links.map((l) => l.courseId);
      const sections = links
        .filter((l) => l.course?.class)
        .map((l) => ({
          courseId: l.courseId,
          classId: l.course!.classId,
          label: l.course!.class!.group?.name
            ? `${l.course!.class!.group!.name} · ${l.course!.class!.name}`
            : l.course!.class!.name,
        }));
      const lessons = (ch.lessons ?? []).map((l) => ({
        ...l,
        hasVideo: videoLessonIds.has(l.id),
      }));
      return { ...ch, lessons, sectionCourseIds, sections };
    });

    const { chapterLinks: _chapterLinks, ...courseRest } = course;
    const enrichedCourse = { ...courseRest, chapters };

    if (actor.role === Role.STUDENT || actor.role === Role.PARENT) {
      const studentId = await this.resolveStudentId(actor, childId);
      const today = new Date(
        Date.UTC(
          new Date().getUTCFullYear(),
          new Date().getUTCMonth(),
          new Date().getUTCDate(),
        ),
      );
      const assignments = await this.prisma.orm.Assignment.where({
        classId: course.classId,
        subject: course.name,
      })
        .where((a) => a.deletedAt.isNull())
        .where((a) => a.dueAt.gte(today))
        .include('completions', (c) =>
          c.where({ studentId: studentId! }).select('done'),
        )
        .orderBy((a) => a.dueAt.asc())
        .limit(UNFINISHED_ASSEMBLE_CAP)
        .all();
      const unfinished = assignments
        .filter((a) => !(fromIntBool(a.completions[0]?.done) ?? false))
        .map((a) => ({
          id: a.id,
          title: a.title,
          type: a.type,
          subject: a.subject,
          dueAt: a.dueAt,
          description: a.description,
          done: false,
        }));

      return {
        ...enrichedCourse,
        unfinishedCount: unfinished.length,
        unfinishedAssignments: unfinished,
      };
    }

    // Sibling fan-out metadata only for editors (not homeroom read-only).
    const canEditCurriculum =
      isAdminRole(actor.role) ||
      (actor.role === Role.TEACHER && course.teacherId === actor.id);

    const selfLabel = course.class?.group?.name
      ? `${course.class.group.name} · ${course.class.name}`
      : course.class?.name ?? '';

    const siblingRows = canEditCurriculum
      ? await this.siblingCourseRows(course.id, actor)
      : [{ id: course.id, classId: course.classId, label: selfLabel }];

    return {
      ...enrichedCourse,
      siblingCourseCount: siblingRows.length,
      siblingCourseIds: siblingRows.map((r) => r.id),
      siblingCourses: siblingRows,
    };
  }

  async create(dto: CreateCourseDto, actor: AuthUser) {
    let cq = this.prisma.orm.ClassRoom.where({
      id: dto.classId,
      schoolId: actor.schoolId,
    }).where((r) => r.deletedAt.isNull());
    if (actor.role === Role.TEACHER) {
      cq = cq.where(teacherOwnsClassRoom(actor.id));
    }
    const cls = await cq.first();
    if (!cls) throw new ForbiddenException('Class not found');
    let teacherId: string;
    if (actor.role === Role.TEACHER) {
      teacherId = actor.id;
    } else if (dto.teacherId) {
      await assertSchoolTeacher(this.prisma, dto.teacherId, actor.schoolId);
      teacherId = dto.teacherId;
    } else if (cls.teacherId) {
      teacherId = cls.teacherId;
    } else {
      teacherId = actor.id;
    }
    return this.prisma.orm.Course.create({
      id: newId(),
      name: dto.name,
      description: dto.description || '',
      classId: dto.classId,
      teacherId,
    });
  }

  async update(id: string, dto: UpdateCourseDto, actor: AuthUser) {
    await this.assertCanEdit(id, actor);
    if (dto.classId) {
      const cls = await this.prisma.orm.ClassRoom.where({
        id: dto.classId,
        schoolId: actor.schoolId,
      })
        .where((r) => r.deletedAt.isNull())
        .first();
      if (!cls) throw new ForbiddenException('Class not found');
    }
    if (dto.teacherId) {
      await assertSchoolTeacher(this.prisma, dto.teacherId, actor.schoolId);
    }
    return this.prisma.orm.Course.where({ id }).update({
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.description !== undefined
        ? { description: dto.description }
        : {}),
      ...(dto.classId !== undefined ? { classId: dto.classId } : {}),
      ...(dto.teacherId !== undefined ? { teacherId: dto.teacherId } : {}),
    });
  }

  async remove(id: string, actor: AuthUser) {
    await this.assertCanEdit(id, actor);
    await this.prisma.orm.Course.where({ id }).update({
      deletedAt: new Date(),
    });
    return { ok: true };
  }

  async bulkRemove(ids: string[], actor: AuthUser) {
    if (!isAdminRole(actor.role)) {
      throw new ForbiddenException();
    }
    const schoolIds = await this.schoolClassIds(actor.schoolId);
    const count = await this.prisma.orm.Course.where((c) => c.id.in(ids))
      .where((c) => c.deletedAt.isNull())
      .where((c) => c.classId.in(schoolIds.length ? schoolIds : ['__none__']))
      .updateAndCount({ deletedAt: new Date() });
    return { ok: true, count };
  }

  /** Create one shared Chapter and link it to `sectionCourseIds` (default: all editable siblings). */
  async addChapter(courseId: string, dto: CreateChapterDto, actor: AuthUser) {
    await this.assertCanEdit(courseId, actor);

    const targetIds =
      dto.sectionCourseIds !== undefined
        ? [...new Set([courseId, ...dto.sectionCourseIds])]
        : await this.siblingCourseIds(courseId, actor);

    for (const tid of targetIds) {
      if (tid !== courseId) await this.assertCanEdit(tid, actor);
    }

    const agg = await this.prisma.orm.ChapterCourse.where({
      courseId,
    }).aggregate((a) => ({ n: a.count() }));

    const chapter = await this.prisma.orm.Chapter.create({
      id: newId(),
      title: dto.title,
      sortOrder: dto.sortOrder ?? agg.n,
    });

    await this.prisma.orm.ChapterCourse.createAll(
      targetIds.map((tid) => ({
        id: newId(),
        chapterId: chapter.id,
        courseId: tid,
      })),
    );

    return {
      ...chapter,
      appliedToCourseIds: targetIds,
      appliedToCourseCount: targetIds.length,
    };
  }

  async updateChapter(
    chapterId: string,
    dto: UpdateChapterDto,
    actor: AuthUser,
  ) {
    await this.assertCanEditChapter(chapterId, actor);
    return this.prisma.orm.Chapter.where({ id: chapterId }).update({
      ...(dto.title !== undefined ? { title: dto.title } : {}),
      ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
    });
  }

  /**
   * Create one Lesson under a shared Chapter. If `sectionCourseIds` is given, any courses
   * not yet linked to the chapter get a new ChapterCourse link (editable-only). If omitted,
   * defaults to ensuring links to all sibling section courses of the chapter's first linked
   * course that the actor can edit.
   */
  async addLesson(chapterId: string, dto: CreateLessonDto, actor: AuthUser) {
    const { links } = await this.assertCanEditChapter(chapterId, actor);
    const existingCourseIds = links.map((l) => l.courseId);

    let targetCourseIds: string[];
    if (dto.sectionCourseIds !== undefined) {
      targetCourseIds = [
        ...new Set([...existingCourseIds, ...dto.sectionCourseIds]),
      ];
    } else {
      const firstCourseId = existingCourseIds[0];
      targetCourseIds = firstCourseId
        ? await this.siblingCourseIds(firstCourseId, actor)
        : [];
    }

    const missing = targetCourseIds.filter(
      (cid) => !existingCourseIds.includes(cid),
    );
    for (const tid of missing) {
      await this.assertCanEdit(tid, actor);
    }
    if (missing.length) {
      await this.prisma.orm.ChapterCourse.createAll(
        missing.map((courseId) => ({
          id: newId(),
          chapterId,
          courseId,
        })),
      );
    }

    const agg = await this.prisma.orm.Lesson.where({
      chapterId,
    }).aggregate((a) => ({ n: a.count() }));

    const lesson = await this.prisma.orm.Lesson.create({
      id: newId(),
      chapterId,
      title: dto.title,
      description: dto.description || '',
      sortOrder: dto.sortOrder ?? agg.n,
    });

    return {
      ...lesson,
      appliedToCourseIds: targetCourseIds,
      appliedToCourseCount: targetCourseIds.length,
    };
  }

  async updateLesson(lessonId: string, dto: UpdateLessonDto, actor: AuthUser) {
    const lesson = await this.prisma.orm.Lesson.where({ id: lessonId }).first();
    if (!lesson) throw new NotFoundException('Lesson not found');
    await this.assertCanEditChapter(lesson.chapterId, actor);
    return this.prisma.orm.Lesson.where({ id: lessonId }).update({
      ...(dto.title !== undefined ? { title: dto.title } : {}),
      ...(dto.description !== undefined
        ? { description: dto.description }
        : {}),
      ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
    });
  }

  /**
   * Same-subject courses across sections of the same ClassGroup that this
   * actor can edit (teachers: only courses they teach). Always includes source.
   */
  private async siblingCourseRows(
    courseId: string,
    actor: AuthUser,
  ): Promise<SiblingCourseRow[]> {
    await this.assertCanEdit(courseId, actor);
    const course = await this.prisma.orm.Course.where({ id: courseId })
      .where((c) => c.deletedAt.isNull())
      .include('class', (cl) =>
        cl
          .select('id', 'name', 'groupId')
          .include('group', (g) => g.select('id', 'name')),
      )
      .first();
    if (!course) throw new NotFoundException('Course not found');

    const selfLabel = course.class?.group?.name
      ? `${course.class.group.name} · ${course.class.name}`
      : course.class?.name ?? '';
    const self: SiblingCourseRow = {
      id: courseId,
      classId: course.classId,
      label: selfLabel,
    };

    const groupId = course.class?.groupId;
    if (!groupId) return [self];

    const sections = await this.prisma.orm.ClassRoom.where({ groupId })
      .where((r) => r.deletedAt.isNull())
      .select('id')
      .all();
    const classIds = sections.map((s) => s.id);
    if (!classIds.length) return [self];

    let q = this.prisma.orm.Course.where((c) => c.deletedAt.isNull())
      .where((c) => c.name.eq(course.name))
      .where((c) => c.classId.in(classIds));
    if (actor.role === Role.TEACHER) {
      q = q.where((c) => c.teacherId.eq(actor.id));
    }
    const rows = await q
      .include('class', (cl) =>
        cl
          .select('id', 'name')
          .include('group', (g) => g.select('id', 'name')),
      )
      .all();

    const mapped: SiblingCourseRow[] = rows.map((r) => ({
      id: r.id,
      classId: r.classId,
      label: r.class?.group?.name
        ? `${r.class.group.name} · ${r.class.name}`
        : r.class?.name ?? '',
    }));
    return mapped.some((m) => m.id === courseId) ? mapped : [self, ...mapped];
  }

  private async siblingCourseIds(
    courseId: string,
    actor: AuthUser,
  ): Promise<string[]> {
    const rows = await this.siblingCourseRows(courseId, actor);
    return rows.map((r) => r.id);
  }

  private async assertCanEdit(courseId: string, actor: AuthUser) {
    const schoolIds = await this.schoolClassIds(actor.schoolId);
    const course = await this.prisma.orm.Course.where({ id: courseId })
      .where((c) => c.deletedAt.isNull())
      .where((c) => c.classId.in(schoolIds.length ? schoolIds : ['__none__']))
      .first();
    if (!course) throw new NotFoundException('Course not found');
    if (actor.role === Role.TEACHER && course.teacherId !== actor.id) {
      throw new ForbiddenException('Not your course');
    }
    if (!isAdminRole(actor.role) && actor.role !== Role.TEACHER) {
      throw new ForbiddenException();
    }
  }

  /**
   * Authorize a chapter edit via ANY of its ChapterCourse links: the chapter must have at
   * least one link to a non-deleted course in the actor's school, and (for teachers) at
   * least one of those linked courses must be one they teach.
   */
  private async assertCanEditChapter(chapterId: string, actor: AuthUser) {
    const schoolIds = await this.schoolClassIds(actor.schoolId);
    const chapter = await this.prisma.orm.Chapter.where({ id: chapterId })
      .include('courseLinks', (cl) => cl.include('course'))
      .first();
    if (!chapter) throw new NotFoundException('Chapter not found');

    const links = chapter.courseLinks.filter(
      (l) =>
        l.course &&
        !l.course.deletedAt &&
        schoolIds.includes(l.course.classId),
    );
    if (!links.length) throw new NotFoundException('Chapter not found');

    const canEdit = isAdminRole(actor.role)
      ? true
      : actor.role === Role.TEACHER
        ? links.some((l) => l.course!.teacherId === actor.id)
        : false;
    if (!canEdit) throw new ForbiddenException('Not your chapter');

    return { chapter, links };
  }
}
