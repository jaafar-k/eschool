import {
  Role,
  AssignmentType,
  GradingMode,
  AttendanceStatus,
  AttachmentTargetType,
  CommentTargetType,
  ScheduleSessionKind,
} from '../src/prisma/enums.js';
import { newId } from '../src/prisma/ids.js';
import { asIntBool } from '../src/prisma/dates.js';
import {
  DEFAULT_PRIMARY,
  DEFAULT_SECONDARY,
} from '../src/schools/brand-defaults.js';
import { db } from './create-client.js';
import * as bcrypt from 'bcryptjs';
import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';

/** UTC midnight today (seed run time). All seed dates are relative to this. */
function utcToday(): Date {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/** Noon UTC on today + offsetDays (assignments). */
function utcDay(offsetDays: number) {
  const start = utcToday();
  start.setUTCDate(start.getUTCDate() + offsetDays);
  start.setUTCHours(12, 0, 0, 0);
  return start;
}

/**
 * Session start for a weekday in weekIndex weeks from the current week.
 * weekday: 0=Sun … 6=Sat (UTC). Skips if that occurrence is before today.
 */
function sessionOnWeekday(
  weekday: number,
  hour: number,
  weekIndex: number,
  minutes = 0,
): Date | null {
  const today = utcToday();
  const current = today.getUTCDay();
  let delta = (weekday - current + 7) % 7;
  const start = new Date(today);
  start.setUTCDate(start.getUTCDate() + delta + weekIndex * 7);
  if (start < today) return null;
  start.setUTCHours(hour, minutes, 0, 0);
  return start;
}

function endAt(start: Date, durationMins: number) {
  return new Date(start.getTime() + durationMins * 60_000);
}

/** Cover ~one calendar month of weekly timetable. */
const TIMETABLE_WEEKS = 5;

const FIRST_NAMES = [
  'Ali', 'Sara', 'Omar', 'Lina', 'Youssef', 'Maya', 'Karim', 'Nora',
  'Hassan', 'Rana', 'Tariq', 'Dina', 'Samir', 'Hala', 'Ziad', 'Farah',
  'Nabil', 'Yara', 'Adel', 'Rania', 'Basel', 'Jana', 'Fadi', 'Mira',
];
const LAST_NAMES = [
  'Hassan', 'Khoury', 'Nasser', 'Saleh', 'Farhat', 'Mansour', 'Haddad',
  'Aoun', 'Rahal', 'Sabbagh', 'Karam', 'Daher', 'Saad', 'Bitar',
];

async function wipe() {
  // FK-safe order (children before parents)
  await db.orm.Attachment.deleteAll();
  await db.orm.Comment.deleteAll();
  await db.orm.QuizAnswer.deleteAll();
  await db.orm.QuizOption.deleteAll();
  await db.orm.QuizQuestion.deleteAll();
  await db.orm.AssignmentStep.deleteAll();
  await db.orm.Lesson.deleteAll();
  await db.orm.ChapterCourse.deleteAll();
  await db.orm.Chapter.deleteAll();
  await db.orm.ScheduleSession.deleteAll();
  await db.orm.ScheduleHoliday.deleteAll();
  await db.orm.Course.deleteAll();
  await db.orm.AssignmentCompletion.deleteAll();
  await db.orm.Assignment.deleteAll();
  await db.orm.GradeEntry.deleteAll();
  await db.orm.Semester.deleteAll();
  await db.orm.Announcement.deleteAll();
  await db.orm.AttendanceRecord.deleteAll();
  await db.orm.AttendanceSession.deleteAll();
  await db.orm.Message.deleteAll();
  await db.orm.Conversation.deleteAll();
  await db.orm.Enrollment.deleteAll();
  await db.orm.ParentLink.deleteAll();
  await db.orm.RefreshToken.deleteAll();
  await db.orm.AuditLog.deleteAll();
  await db.orm.ClassRoom.deleteAll();
  await db.orm.ClassGroup.deleteAll();
  await db.orm.User.deleteAll();
  await db.orm.School.deleteAll();
  await db.orm.Organization.deleteAll();
}

async function main() {
  try {
    await wipe();

    const organization = await db.orm.Organization.create({
      id: newId(),
      name: 'Sunrise Academy',
    });

    const school = await db.orm.School.create({
      id: newId(),
      organizationId: organization.id,
      name: 'Sunrise Academy - Downtown',
      code: 'DTN',
      area: 'Downtown',
      timezone: 'UTC',
      primaryColor: DEFAULT_PRIMARY,
      secondaryColor: DEFAULT_SECONDARY,
      logoUrl: null,
    });

    const northBranch = await db.orm.School.create({
      id: newId(),
      organizationId: organization.id,
      name: 'Sunrise Academy - North',
      code: 'NTH',
      area: 'North District',
      timezone: 'UTC',
      primaryColor: DEFAULT_PRIMARY,
      secondaryColor: DEFAULT_SECONDARY,
      logoUrl: null,
    });

    const passwordHash = await bcrypt.hash('Password1', 10);

    const admin = await db.orm.User.create({
      id: newId(),
      email: 'admin@eschool.test',
      passwordHash,
      firstName: 'Ada',
      lastName: 'Admin',
      role: Role.ORG_ADMIN,
      schoolId: school.id,
    });

    await db.orm.User.create({
      id: newId(),
      email: 'branch-admin@eschool.test',
      passwordHash,
      firstName: 'Ben',
      lastName: 'Branch',
      role: Role.ADMIN,
      schoolId: northBranch.id,
    });

    type TeacherSpec = {
      email: string;
      firstName: string;
      lastName: string;
      key: string;
    };
    const teacherSpecs: TeacherSpec[] = [
      { key: 'math', email: 'math-teacher@eschool.test', firstName: 'Mona', lastName: 'Math' },
      { key: 'science', email: 'science-teacher@eschool.test', firstName: 'Samir', lastName: 'Science' },
      { key: 'physics', email: 'physics-teacher@eschool.test', firstName: 'Paula', lastName: 'Physics' },
      { key: 'english', email: 'english-teacher@eschool.test', firstName: 'Elena', lastName: 'English' },
      { key: 'arabic', email: 'arabic-teacher@eschool.test', firstName: 'Amira', lastName: 'Arabic' },
      {
        key: 'history',
        email: 'history-geography-teacher@eschool.test',
        firstName: 'Hadi',
        lastName: 'History',
      },
    ];

    const teachers: Record<string, { id: string; email: string }> = {};
    for (const t of teacherSpecs) {
      const u = await db.orm.User.create({
        id: newId(),
        email: t.email,
        passwordHash,
        firstName: t.firstName,
        lastName: t.lastName,
        role: Role.TEACHER,
        schoolId: school.id,
      });
      teachers[t.key] = { id: u.id, email: u.email };
    }

    const parent = await db.orm.User.create({
      id: newId(),
      email: 'parent@eschool.test',
      passwordHash,
      firstName: 'Pat',
      lastName: 'Parent',
      role: Role.PARENT,
      schoolId: school.id,
    });

    const demoStudent = await db.orm.User.create({
      id: newId(),
      email: 'student@eschool.test',
      passwordHash,
      firstName: 'Sam',
      lastName: 'Student',
      role: Role.STUDENT,
      schoolId: school.id,
    });

    // Optional homeroom: only 5A has one; others null (course teachers own subjects).
    const grade5 = await db.orm.ClassGroup.create({
      id: newId(),
      name: 'Grade 5',
      gradeLevel: '5',
      sortOrder: 5,
      schoolId: school.id,
    });
    const grade6 = await db.orm.ClassGroup.create({
      id: newId(),
      name: 'Grade 6',
      gradeLevel: '6',
      sortOrder: 6,
      schoolId: school.id,
    });

    const g5a = await db.orm.ClassRoom.create({
      id: newId(),
      name: '5-A',
      gradeLevel: '5',
      sectionCode: 'A',
      groupId: grade5.id,
      schoolId: school.id,
      teacherId: teachers.english.id,
    });
    const g5b = await db.orm.ClassRoom.create({
      id: newId(),
      name: '5-B',
      gradeLevel: '5',
      sectionCode: 'B',
      groupId: grade5.id,
      schoolId: school.id,
      teacherId: null,
    });
    const g6a = await db.orm.ClassRoom.create({
      id: newId(),
      name: '6-A',
      gradeLevel: '6',
      sectionCode: 'A',
      groupId: grade6.id,
      schoolId: school.id,
      teacherId: null,
    });
    const g6b = await db.orm.ClassRoom.create({
      id: newId(),
      name: '6-B',
      gradeLevel: '6',
      sectionCode: 'B',
      groupId: grade6.id,
      schoolId: school.id,
      teacherId: teachers.arabic.id,
    });

    const classes = [
      { cls: g5a, grade: '5', section: 'A' },
      { cls: g5b, grade: '5', section: 'B' },
      { cls: g6a, grade: '6', section: 'A' },
      { cls: g6b, grade: '6', section: 'B' },
    ];

    // ~20 students per class (demo student in 5A + 19 generated)
    const studentsByClass: Record<string, string[]> = {};
    let studentSeq = 0;
    for (const { cls, grade, section } of classes) {
      const ids: string[] = [];
      if (cls.id === g5a.id) ids.push(demoStudent.id);

      const target = 20;
      while (ids.length < target) {
        const i = studentSeq++;
        const first = FIRST_NAMES[i % FIRST_NAMES.length];
        const last = LAST_NAMES[Math.floor(i / FIRST_NAMES.length) % LAST_NAMES.length];
        const email = `student.g${grade}${section.toLowerCase()}.${i + 1}@eschool.test`;
        const u = await db.orm.User.create({
          id: newId(),
          email,
          passwordHash,
          firstName: first,
          lastName: last,
          role: Role.STUDENT,
          schoolId: school.id,
        });
        ids.push(u.id);
      }
      studentsByClass[cls.id] = ids;
      await db.orm.Enrollment.createAll(
        ids.map((studentId) => ({
          id: newId(),
          classId: cls.id,
          studentId,
        })),
      );
    }

    await db.orm.ParentLink.create({
      id: newId(),
      parentId: parent.id,
      childId: demoStudent.id,
    });

    type CourseSpec = {
      name: string;
      description: string;
      teacherKey: string;
    };

    const g5Courses: CourseSpec[] = [
      { name: 'Math (G5)', description: 'Arithmetic and geometry', teacherKey: 'math' },
      { name: 'Physics (G5)', description: 'Forces and motion for Grade 5', teacherKey: 'physics' },
      { name: 'Chemistry (G5)', description: 'Matter and materials', teacherKey: 'science' },
      { name: 'Biology (G5)', description: 'Living things', teacherKey: 'science' },
      { name: 'Arabic (G5)', description: 'Arabic language arts', teacherKey: 'arabic' },
      { name: 'English (G5)', description: 'Reading and writing', teacherKey: 'english' },
    ];
    const g6Courses: CourseSpec[] = [
      { name: 'Math (G6)', description: 'Algebra foundations', teacherKey: 'math' },
      { name: 'Physics (G6)', description: 'Energy and electricity for Grade 6', teacherKey: 'physics' },
      { name: 'Chemistry (G6)', description: 'Atoms and reactions', teacherKey: 'science' },
      { name: 'Geography (G6)', description: 'Maps and regions', teacherKey: 'history' },
      { name: 'History (G6)', description: 'Ancient civilizations', teacherKey: 'history' },
      { name: 'English (G6)', description: 'Literature and grammar', teacherKey: 'english' },
      { name: 'Arabic (G6)', description: 'Arabic composition', teacherKey: 'arabic' },
    ];

    /**
     * Per-section Course rows + shared Chapters linked via ChapterCourse.
     * Curriculum content (chapters/lessons/attachments) is not duplicated per section.
     */
    async function linkChapterToCourses(chapterId: string, courseIds: string[]) {
      await db.orm.ChapterCourse.createAll(
        courseIds.map((courseId) => ({
          id: newId(),
          chapterId,
          courseId,
        })),
      );
    }

    async function seedSharedUnit(
      courseIds: string[],
      title: string,
      sortOrder: number,
      lessons: { title: string; description: string }[],
    ) {
      const chapter = await db.orm.Chapter.create({
        id: newId(),
        title,
        sortOrder,
      });
      await linkChapterToCourses(chapter.id, courseIds);
      await db.orm.Lesson.createAll(
        lessons.map((l, i) => ({
          id: newId(),
          chapterId: chapter.id,
          title: l.title,
          description: l.description,
          sortOrder: i,
        })),
      );
      return chapter.id;
    }

    async function seedCoursesForGroup(
      classIds: string[],
      specs: CourseSpec[],
    ) {
      const maps: Record<string, Record<string, string>> = {};
      for (const classId of classIds) maps[classId] = {};

      for (const spec of specs) {
        const courseIds: string[] = [];
        for (const classId of classIds) {
          const course = await db.orm.Course.create({
            id: newId(),
            name: spec.name,
            description: spec.description,
            classId,
            teacherId: teachers[spec.teacherKey].id,
          });
          maps[classId][spec.name] = course.id;
          courseIds.push(course.id);
        }

        // Unit 1 - shared across every section of this subject
        await seedSharedUnit(courseIds, 'Unit 1', 0, [
          {
            title: 'Introduction',
            description: `Intro to ${spec.name}`,
          },
          {
            title: 'Practice',
            description: 'Exercises and review',
          },
        ]);

        // Unit 2 - also shared (shows multi-unit shared curriculum)
        await seedSharedUnit(courseIds, 'Unit 2', 1, [
          {
            title: 'Core concepts',
            description: `Key ideas for ${spec.name}`,
          },
          {
            title: 'Application',
            description: 'Apply what you learned',
          },
        ]);
      }
      return maps;
    }

    const g5Maps = await seedCoursesForGroup([g5a.id, g5b.id], g5Courses);
    const g6Maps = await seedCoursesForGroup([g6a.id, g6b.id], g6Courses);
    const courseMaps: Record<string, Record<string, string>> = {
      ...g5Maps,
      ...g6Maps,
    };

    // Section-specific chapter: Math G6 remedial only for 6-B (not 6-A)
    {
      const mathG6b = courseMaps[g6b.id]['Math (G6)'];
      await seedSharedUnit(
        [mathG6b],
        'Remedial - equations',
        2,
        [
          {
            title: 'Catch-up session',
            description: 'Extra practice for section 6-B only',
          },
        ],
      );
    }

    const today = utcDay(0);

    // Attendance for 5A (homeroom English teacher)
    const session = await db.orm.AttendanceSession.create({
      id: newId(),
      classId: g5a.id,
      date: today,
    });
    await db.orm.AttendanceRecord.createAll(
      studentsByClass[g5a.id].slice(0, 10).map((studentId, i) => ({
        id: newId(),
        sessionId: session.id,
        studentId,
        status: i % 7 === 0 ? AttendanceStatus.LATE : AttendanceStatus.PRESENT,
      })),
    );

    await db.orm.Announcement.create({
      id: newId(),
      classId: g5a.id,
      authorId: teachers.english.id,
      title: 'Welcome back',
      body: 'Please bring your reading book tomorrow.',
    });

    const year = new Date().getUTCFullYear();
    const fallSemester = await db.orm.Semester.create({
      id: newId(),
      schoolId: school.id,
      name: `Fall ${year - 1}`,
      sortOrder: 0,
      startsAt: utcDay(-90),
      endsAt: utcDay(0),
    });
    const springSemester = await db.orm.Semester.create({
      id: newId(),
      schoolId: school.id,
      name: `Spring ${year}`,
      sortOrder: 1,
      startsAt: utcDay(1),
      endsAt: utcDay(120),
    });

    // Sample grades for demo student (split across semesters)
    await db.orm.GradeEntry.createAll([
      {
        id: newId(),
        classId: g5a.id,
        studentId: demoStudent.id,
        subject: 'Math (G5)',
        courseId: courseMaps[g5a.id]['Math (G5)'],
        semesterId: fallSemester.id,
        score: 91,
        letter: 'A-',
        datedAt: today,
      },
      {
        id: newId(),
        classId: g5a.id,
        studentId: demoStudent.id,
        subject: 'Physics (G5)',
        courseId: courseMaps[g5a.id]['Physics (G5)'],
        semesterId: fallSemester.id,
        score: 88,
        letter: 'B+',
        datedAt: today,
      },
      {
        id: newId(),
        classId: g5a.id,
        studentId: demoStudent.id,
        subject: 'English (G5)',
        courseId: courseMaps[g5a.id]['English (G5)'],
        semesterId: springSemester.id,
        score: 94,
        letter: 'A',
        datedAt: today,
      },
    ]);

    type HwSpec = {
      classId: string;
      subject: string;
      title: string;
      /** Days from seed run (0 = today). Spread across ~next month. */
      day: number;
      createdBy: string;
      type?: AssignmentType;
    };

    const hw: HwSpec[] = [
      // --- This week (home focus: tomorrow + this week) ---
      { classId: g5a.id, subject: 'Math (G5)', title: 'Fractions worksheet', day: 0, createdBy: teachers.math.id },
      { classId: g5b.id, subject: 'Math (G5)', title: 'Fractions worksheet', day: 0, createdBy: teachers.math.id },
      { classId: g5a.id, subject: 'Physics (G5)', title: 'Forces worksheet', day: 0, createdBy: teachers.physics.id },
      // Tomorrow (dashboard "Homework" / focus)
      { classId: g5a.id, subject: 'English (G5)', title: 'Read pages 20–25', day: 1, createdBy: teachers.english.id },
      { classId: g5a.id, subject: 'Biology (G5)', title: 'Plant cell diagram', day: 1, createdBy: teachers.science.id },
      { classId: g5a.id, subject: 'Math (G5)', title: 'Quick check - fractions', day: 1, createdBy: teachers.math.id, type: AssignmentType.TEST },
      { classId: g6a.id, subject: 'Math (G6)', title: 'Linear equations set A', day: 1, createdBy: teachers.math.id },
      { classId: g6b.id, subject: 'Math (G6)', title: 'Linear equations set B', day: 1, createdBy: teachers.math.id },
      { classId: g6a.id, subject: 'Physics (G6)', title: 'Circuits homework', day: 1, createdBy: teachers.physics.id },
      { classId: g5a.id, subject: 'Chemistry (G5)', title: 'States of matter lab notes', day: 2, createdBy: teachers.science.id },
      { classId: g5b.id, subject: 'Physics (G5)', title: 'Motion lab notes', day: 2, createdBy: teachers.physics.id },
      { classId: g5a.id, subject: 'Arabic (G5)', title: 'Vocabulary list 4', day: 2, createdBy: teachers.arabic.id },
      { classId: g6a.id, subject: 'Geography (G6)', title: 'Map labeling Africa', day: 2, createdBy: teachers.history.id },
      { classId: g6a.id, subject: 'History (G6)', title: 'Egypt timeline', day: 3, createdBy: teachers.history.id },
      { classId: g6b.id, subject: 'Arabic (G6)', title: 'Composition draft', day: 3, createdBy: teachers.arabic.id },
      { classId: g5a.id, subject: 'Math (G5)', title: 'Geometry quiz', day: 4, createdBy: teachers.math.id, type: AssignmentType.TEST },
      { classId: g6a.id, subject: 'Math (G6)', title: 'Algebra mid-unit test', day: 5, createdBy: teachers.math.id, type: AssignmentType.TEST },
      { classId: g5a.id, subject: 'Physics (G5)', title: 'Energy transfer questions', day: 5, createdBy: teachers.physics.id },
      { classId: g5a.id, subject: 'Math (G5)', title: 'Decimals practice set', day: 6, createdBy: teachers.math.id },

      // --- Week 2 ---
      { classId: g5a.id, subject: 'English (G5)', title: 'Book report outline', day: 8, createdBy: teachers.english.id },
      { classId: g5a.id, subject: 'Chemistry (G5)', title: 'Periodic table worksheet', day: 9, createdBy: teachers.science.id },
      { classId: g5b.id, subject: 'Math (G5)', title: 'Word problems set B', day: 9, createdBy: teachers.math.id },
      { classId: g6a.id, subject: 'Physics (G6)', title: "Ohm's law problems", day: 10, createdBy: teachers.physics.id },
      { classId: g5a.id, subject: 'Arabic (G5)', title: 'Reading comprehension 5', day: 11, createdBy: teachers.arabic.id },
      { classId: g5a.id, subject: 'Biology (G5)', title: 'Photosynthesis quiz', day: 12, createdBy: teachers.science.id, type: AssignmentType.TEST },
      { classId: g6a.id, subject: 'History (G6)', title: 'Ancient trade routes essay', day: 13, createdBy: teachers.history.id },
      { classId: g6b.id, subject: 'Math (G6)', title: 'Inequalities practice', day: 13, createdBy: teachers.math.id },

      // --- Week 3 ---
      { classId: g5a.id, subject: 'Math (G5)', title: 'Area & perimeter review', day: 15, createdBy: teachers.math.id },
      { classId: g5a.id, subject: 'Physics (G5)', title: 'Simple machines notes', day: 16, createdBy: teachers.physics.id },
      { classId: g5b.id, subject: 'Physics (G5)', title: 'Forces revision sheet', day: 16, createdBy: teachers.physics.id },
      { classId: g6a.id, subject: 'Geography (G6)', title: 'Climate zones poster', day: 17, createdBy: teachers.history.id },
      { classId: g5a.id, subject: 'English (G5)', title: 'Grammar worksheet 8', day: 18, createdBy: teachers.english.id },
      { classId: g6a.id, subject: 'Math (G6)', title: 'Unit quiz - equations', day: 19, createdBy: teachers.math.id, type: AssignmentType.TEST },
      { classId: g5a.id, subject: 'Arabic (G5)', title: 'Dictation practice', day: 20, createdBy: teachers.arabic.id },

      // --- Week 4 (~end of month) ---
      { classId: g5a.id, subject: 'Chemistry (G5)', title: 'Lab safety review', day: 22, createdBy: teachers.science.id },
      { classId: g6a.id, subject: 'Physics (G6)', title: 'Series & parallel circuits', day: 23, createdBy: teachers.physics.id },
      { classId: g5a.id, subject: 'Math (G5)', title: 'End-of-month review pack', day: 24, createdBy: teachers.math.id },
      { classId: g5a.id, subject: 'Biology (G5)', title: 'Ecosystems reading', day: 25, createdBy: teachers.science.id },
      { classId: g6b.id, subject: 'Arabic (G6)', title: 'Poetry analysis', day: 26, createdBy: teachers.arabic.id },
      { classId: g5a.id, subject: 'Physics (G5)', title: 'Unit test - forces & energy', day: 27, createdBy: teachers.physics.id, type: AssignmentType.TEST },
      { classId: g6a.id, subject: 'History (G6)', title: 'Month review quiz', day: 28, createdBy: teachers.history.id, type: AssignmentType.TEST },
    ];

    for (const h of hw) {
      await db.orm.Assignment.create({
        id: newId(),
        type: h.type || AssignmentType.HOMEWORK,
        title: h.title,
        description: `Complete ${h.title}`,
        subject: h.subject,
        classId: h.classId,
        createdById: h.createdBy,
        dueAt: utcDay(h.day),
      });
    }

    const firstHw = await db.orm.Assignment.where({
      classId: g5a.id,
      title: 'Forces worksheet',
    }).first();
    let completionId: string | null = null;
    if (firstHw) {
      // Demo MANUAL grading: student submitted text+file; teacher can score in app
      await db.orm.Assignment.where({ id: firstHw.id }).update({
        gradingMode: GradingMode.MANUAL,
        maxScore: 10,
        description:
          'Complete the Forces worksheet. Upload your work and add a short note. This assignment is manually graded (out of 10).',
      });
      const completion = await db.orm.AssignmentCompletion.create({
        id: newId(),
        assignmentId: firstHw.id,
        studentId: demoStudent.id,
        done: asIntBool(true),
        submittedAt: new Date(),
        submissionText:
          'Friction opposes motion. I drew free-body diagrams for questions 1–4.',
      });
      completionId = completion.id;
    }

    // Sample attachment + comment metadata (tiny placeholder files on disk)
    const uploadsDir = path.join(process.cwd(), 'uploads');
    if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

    const physicsCourseId = courseMaps[g5a.id]['Physics (G5)'];
    const physicsLink = await db.orm.ChapterCourse.where({
      courseId: physicsCourseId,
    })
      .include('chapter')
      .first();
    const physicsChapter = physicsLink?.chapter ?? null;
    const introLesson = physicsChapter
      ? await db.orm.Lesson.where({
          chapterId: physicsChapter.id,
          title: 'Introduction',
        }).first()
      : null;
    if (introLesson) {
      const storedName = `${randomUUID()}.txt`;
      fs.writeFileSync(
        path.join(uploadsDir, storedName),
        'Sample lesson handout for Forces unit.\n',
      );
      await db.orm.Attachment.create({
        id: newId(),
        targetType: AttachmentTargetType.LESSON,
        targetId: introLesson.id,
        filename: 'forces-intro.txt',
        storedName,
        mimeType: 'text/plain',
        size: 40,
        uploaderId: teachers.physics.id,
      });
      await db.orm.Comment.create({
        id: newId(),
        targetType: CommentTargetType.LESSON,
        targetId: introLesson.id,
        body: 'Looking forward to the lab!',
        authorId: demoStudent.id,
      });
    }

    if (firstHw) {
      const storedName = `${randomUUID()}.txt`;
      fs.writeFileSync(
        path.join(uploadsDir, storedName),
        'Homework instructions: answer questions 1–5.\n',
      );
      await db.orm.Attachment.create({
        id: newId(),
        targetType: AttachmentTargetType.ASSIGNMENT,
        targetId: firstHw.id,
        filename: 'forces-hw-instructions.txt',
        storedName,
        mimeType: 'text/plain',
        size: 48,
        uploaderId: teachers.physics.id,
      });
      await db.orm.Comment.create({
        id: newId(),
        targetType: CommentTargetType.ASSIGNMENT,
        targetId: firstHw.id,
        body: 'Is the diagram required?',
        authorId: demoStudent.id,
      });
    }

    if (completionId) {
      const storedName = `${randomUUID()}.txt`;
      fs.writeFileSync(
        path.join(uploadsDir, storedName),
        'My worksheet answers (demo submission).\n',
      );
      await db.orm.Attachment.create({
        id: newId(),
        targetType: AttachmentTargetType.SUBMISSION,
        targetId: completionId,
        filename: 'my-answers.txt',
        storedName,
        mimeType: 'text/plain',
        size: 40,
        uploaderId: demoStudent.id,
      });
    }

    type WeeklySlot = {
      classId: string;
      /** 0=Sun … 6=Sat (UTC), school week Mon–Fri. */
      weekday: number;
      hour: number;
      title: string;
      subject: string;
      courseKey: string;
      room: string;
    };

    // Weekly template - expanded for TIMETABLE_WEEKS from seed run time.
    const weeklySlots: WeeklySlot[] = [
      // Monday
      { classId: g5a.id, weekday: 1, hour: 8, title: 'Math', subject: 'Math (G5)', courseKey: 'Math (G5)', room: 'Room 10' },
      { classId: g5b.id, weekday: 1, hour: 10, title: 'Math', subject: 'Math (G5)', courseKey: 'Math (G5)', room: 'Room 11' },
      { classId: g6a.id, weekday: 1, hour: 12, title: 'Math', subject: 'Math (G6)', courseKey: 'Math (G6)', room: 'Room 20' },
      { classId: g5a.id, weekday: 1, hour: 9, title: 'Physics', subject: 'Physics (G5)', courseKey: 'Physics (G5)', room: 'Lab A' },
      { classId: g5a.id, weekday: 1, hour: 11, title: 'English', subject: 'English (G5)', courseKey: 'English (G5)', room: 'Room 12' },
      { classId: g5a.id, weekday: 1, hour: 13, title: 'Arabic', subject: 'Arabic (G5)', courseKey: 'Arabic (G5)', room: 'Room 14' },
      { classId: g6a.id, weekday: 1, hour: 10, title: 'Physics G6', subject: 'Physics (G6)', courseKey: 'Physics (G6)', room: 'Lab C' },
      { classId: g6a.id, weekday: 1, hour: 14, title: 'History', subject: 'History (G6)', courseKey: 'History (G6)', room: 'Room 20' },
      // Tuesday
      { classId: g6b.id, weekday: 2, hour: 8, title: 'Math', subject: 'Math (G6)', courseKey: 'Math (G6)', room: 'Room 21' },
      { classId: g5a.id, weekday: 2, hour: 9, title: 'Chemistry', subject: 'Chemistry (G5)', courseKey: 'Chemistry (G5)', room: 'Lab A' },
      { classId: g5a.id, weekday: 2, hour: 11, title: 'Physics', subject: 'Physics (G5)', courseKey: 'Physics (G5)', room: 'Lab A' },
      { classId: g5b.id, weekday: 2, hour: 13, title: 'Physics', subject: 'Physics (G5)', courseKey: 'Physics (G5)', room: 'Lab A' },
      { classId: g6a.id, weekday: 2, hour: 9, title: 'Geography', subject: 'Geography (G6)', courseKey: 'Geography (G6)', room: 'Room 21' },
      // Wednesday
      { classId: g5a.id, weekday: 3, hour: 8, title: 'Math', subject: 'Math (G5)', courseKey: 'Math (G5)', room: 'Room 10' },
      { classId: g5b.id, weekday: 3, hour: 10, title: 'Math', subject: 'Math (G5)', courseKey: 'Math (G5)', room: 'Room 11' },
      { classId: g5a.id, weekday: 3, hour: 9, title: 'English', subject: 'English (G5)', courseKey: 'English (G5)', room: 'Room 12' },
      { classId: g5a.id, weekday: 3, hour: 13, title: 'Biology', subject: 'Biology (G5)', courseKey: 'Biology (G5)', room: 'Lab B' },
      { classId: g6a.id, weekday: 3, hour: 11, title: 'Chemistry', subject: 'Chemistry (G6)', courseKey: 'Chemistry (G6)', room: 'Lab C' },
      { classId: g6b.id, weekday: 3, hour: 13, title: 'Arabic', subject: 'Arabic (G6)', courseKey: 'Arabic (G6)', room: 'Room 14' },
      // Thursday
      { classId: g6a.id, weekday: 4, hour: 9, title: 'Math', subject: 'Math (G6)', courseKey: 'Math (G6)', room: 'Room 20' },
      { classId: g6b.id, weekday: 4, hour: 11, title: 'Math', subject: 'Math (G6)', courseKey: 'Math (G6)', room: 'Room 21' },
      { classId: g5a.id, weekday: 4, hour: 10, title: 'Arabic', subject: 'Arabic (G5)', courseKey: 'Arabic (G5)', room: 'Room 14' },
      { classId: g5a.id, weekday: 4, hour: 12, title: 'Biology', subject: 'Biology (G5)', courseKey: 'Biology (G5)', room: 'Lab B' },
      // Friday
      { classId: g5a.id, weekday: 5, hour: 8, title: 'Math', subject: 'Math (G5)', courseKey: 'Math (G5)', room: 'Room 10' },
      { classId: g5a.id, weekday: 5, hour: 10, title: 'Physics', subject: 'Physics (G5)', courseKey: 'Physics (G5)', room: 'Lab A' },
      { classId: g5b.id, weekday: 5, hour: 9, title: 'English', subject: 'English (G5)', courseKey: 'English (G5)', room: 'Room 12' },
      { classId: g6a.id, weekday: 5, hour: 11, title: 'History', subject: 'History (G6)', courseKey: 'History (G6)', room: 'Room 20' },
      { classId: g6b.id, weekday: 5, hour: 13, title: 'Arabic', subject: 'Arabic (G6)', courseKey: 'Arabic (G6)', room: 'Room 14' },
    ];

    const monthEnd = utcToday();
    monthEnd.setUTCDate(monthEnd.getUTCDate() + 30);

    for (let week = 0; week < TIMETABLE_WEEKS; week++) {
      for (const s of weeklySlots) {
        const startsAt = sessionOnWeekday(s.weekday, s.hour, week);
        if (!startsAt || startsAt >= monthEnd) continue;
        await db.orm.ScheduleSession.create({
          id: newId(),
          classId: s.classId,
          courseId: courseMaps[s.classId][s.courseKey],
          kind: ScheduleSessionKind.LESSON,
          title: s.title,
          subject: s.subject,
          room: s.room,
          startsAt,
          endsAt: endAt(startsAt, 45),
        });
      }
    }

    // Sample DMs so Messages UI isn't empty for demo student
    const classmateId = studentsByClass[g5a.id].find((id) => id !== demoStudent.id)!;
    const mathTeacherId = teachers.math.id;
    const [pairStudentA, pairStudentB] =
      demoStudent.id < classmateId
        ? [demoStudent.id, classmateId]
        : [classmateId, demoStudent.id];
    const [pairMathA, pairMathB] =
      demoStudent.id < mathTeacherId
        ? [demoStudent.id, mathTeacherId]
        : [mathTeacherId, demoStudent.id];

    const classmateThread = await db.orm.Conversation.create({
      id: newId(),
      schoolId: school.id,
      participantAId: pairStudentA,
      participantBId: pairStudentB,
    });
    await db.orm.Message.createAll([
      {
        id: newId(),
        conversationId: classmateThread.id,
        senderId: classmateId,
        body: 'Hey Sam, did you finish the science worksheet?',
        createdAt: new Date(Date.now() - 1000 * 60 * 60 * 26),
      },
      {
        id: newId(),
        conversationId: classmateThread.id,
        senderId: demoStudent.id,
        body: 'Almost - want to review together after lunch?',
        createdAt: new Date(Date.now() - 1000 * 60 * 60 * 25),
        readAt: new Date(Date.now() - 1000 * 60 * 60 * 24),
      },
      {
        id: newId(),
        conversationId: classmateThread.id,
        senderId: classmateId,
        body: 'Sure, library at 1:30?',
        createdAt: new Date(Date.now() - 1000 * 60 * 60 * 5),
      },
    ]);
    await db.orm.Conversation.where({ id: classmateThread.id }).update({
      updatedAt: new Date(Date.now() - 1000 * 60 * 60 * 5),
    });

    const mathThread = await db.orm.Conversation.create({
      id: newId(),
      schoolId: school.id,
      participantAId: pairMathA,
      participantBId: pairMathB,
    });
    await db.orm.Message.createAll([
      {
        id: newId(),
        conversationId: mathThread.id,
        senderId: mathTeacherId,
        body: 'Sam, great work on yesterday’s fractions quiz - keep it up!',
        createdAt: new Date(Date.now() - 1000 * 60 * 60 * 48),
      },
      {
        id: newId(),
        conversationId: mathThread.id,
        senderId: demoStudent.id,
        body: 'Thank you Ms. Math! Can I get a hint on problem 7?',
        createdAt: new Date(Date.now() - 1000 * 60 * 60 * 30),
        readAt: new Date(Date.now() - 1000 * 60 * 60 * 28),
      },
      {
        id: newId(),
        conversationId: mathThread.id,
        senderId: mathTeacherId,
        body: 'Try drawing the mixed numbers as bars first - then compare.',
        createdAt: new Date(Date.now() - 1000 * 60 * 90),
      },
    ]);
    await db.orm.Conversation.where({ id: mathThread.id }).update({
      updatedAt: new Date(Date.now() - 1000 * 60 * 90),
    });

    const totalStudents = Object.values(studentsByClass).reduce((n, a) => n + a.length, 0);

    // Minimal roster on North branch to prove isolation
    const northGroup = await db.orm.ClassGroup.create({
      id: newId(),
      schoolId: northBranch.id,
      name: 'Grade 5',
      gradeLevel: '5',
    });
    await db.orm.ClassRoom.create({
      id: newId(),
      schoolId: northBranch.id,
      groupId: northGroup.id,
      name: '5-A',
      sectionCode: 'A',
      gradeLevel: '5',
    });

    const chapterCount = await db.orm.Chapter.aggregate((a) => ({ n: a.count() }));
    const linkCount = await db.orm.ChapterCourse.aggregate((a) => ({
      n: a.count(),
    }));
    const courseCount = await db.orm.Course.aggregate((a) => ({ n: a.count() }));

    console.log(
      `Seeded Sunrise Academy org (${totalStudents} downtown students, 4 classes + North branch)`,
    );
    console.log('Password for all accounts: Password1');
    console.log('');
    console.log('Org admin (all branches): admin@eschool.test');
    console.log('Branch admin (North only): branch-admin@eschool.test');
    console.log('Parent:  parent@eschool.test  → child student@eschool.test (5-A Downtown)');
    console.log('Student: student@eschool.test (5-A Downtown)');
    console.log('');
    console.log('Teachers (course-assigned; class teacher optional):');
    console.log('  math-teacher@eschool.test              → Math G5A/B + G6A/B (4 classes)');
    console.log('  science-teacher@eschool.test           → Chemistry + Biology (G5), Chemistry (G6)');
    console.log('  physics-teacher@eschool.test           → Physics all sections');
    console.log('  english-teacher@eschool.test           → English all + homeroom Grade 5A');
    console.log('  arabic-teacher@eschool.test            → Arabic all + homeroom Grade 6B');
    console.log('  history-geography-teacher@eschool.test → History + Geography (G6)');
    console.log('');
    console.log('Branches: Downtown (DTN), North (NTH)');
    console.log('Class groups (Downtown): Grade 5 (5-A, 5-B), Grade 6 (6-A, 6-B)');
    console.log('Homeroom: 5-A (English), 6-B (Arabic)');
    console.log(
      `Curriculum: ${courseCount.n} section courses, ${chapterCount.n} shared chapters, ${linkCount.n} chapter↔section links`,
    );
    console.log(
      '  Each subject has Unit 1 + Unit 2 shared across sibling sections; Math G6 also has a 6-B-only remedial chapter.',
    );
    console.log('Sample DMs: student@eschool.test ↔ classmate + math-teacher');
    console.log(
      `Org id: ${organization.id} | Downtown: ${school.id} | North: ${northBranch.id} | OrgAdmin: ${admin.id}`,
    );
  } finally {
    await db.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
