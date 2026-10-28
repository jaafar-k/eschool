/**
 * Core school workflow e2e against a real built Nest process.
 * (tsx NestFactory lacks decorator metadata, so we spawn dist/main.)
 */
import './e2e-env';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import {
  api,
  login,
  resetWorkflowDb,
  startE2eServer,
  type RunningServer,
  type WorkflowFixtures,
} from './e2e-helpers.js';

describe('Core school workflows (e2e)', () => {
  let server: RunningServer;
  let fx: WorkflowFixtures;
  let adminToken: string;
  let teacherToken: string;
  let studentToken: string;
  let outsiderToken: string;
  let outsiderStudentToken: string;
  let parentToken: string;

  before(async () => {
    fx = await resetWorkflowDb();
    server = await startE2eServer();
    adminToken = await login(server.baseUrl, fx.admin.email, fx.admin.password);
    teacherToken = await login(
      server.baseUrl,
      fx.teacher.email,
      fx.teacher.password,
    );
    studentToken = await login(
      server.baseUrl,
      fx.student.email,
      fx.student.password,
    );
    outsiderToken = await login(
      server.baseUrl,
      fx.outsiderTeacher.email,
      fx.outsiderTeacher.password,
    );
    outsiderStudentToken = await login(
      server.baseUrl,
      fx.outsiderStudent.email,
      fx.outsiderStudent.password,
    );
    parentToken = await login(server.baseUrl, fx.parent.email, fx.parent.password);
  });

  after(async () => {
    await server?.stop();
  });

  describe('auth', () => {
    it('rejects bad credentials', async () => {
      const res = await api(server.baseUrl, 'POST', '/api/v1/auth/login', {
        body: { email: fx.admin.email, password: 'not-the-password' },
      });
      assert.equal(res.status, 401);
    });

    it('rejects unauthenticated access to protected routes', async () => {
      assert.equal(
        (await api(server.baseUrl, 'GET', '/api/v1/assignments')).status,
        401,
      );
      assert.equal(
        (await api(server.baseUrl, 'GET', '/api/v1/schedule')).status,
        401,
      );
      assert.equal(
        (await api(server.baseUrl, 'GET', '/api/v1/courses')).status,
        401,
      );
    });

    it('rejects unknown body fields via ValidationPipe', async () => {
      const res = await api(server.baseUrl, 'POST', '/api/v1/schedule', {
        token: adminToken,
        body: {
          classId: fx.classId,
          title: 'Math',
          subject: 'Math',
          startsAt: '2030-01-01T09:00:00.000Z',
          endsAt: '2030-01-01T10:00:00.000Z',
          unexpectedField: true,
        },
      });
      assert.equal(res.status, 400);
    });

    it('returns the current user from /auth/me', async () => {
      const res = await api(server.baseUrl, 'GET', '/api/v1/auth/me', {
        token: studentToken,
      });
      assert.equal(res.status, 200);
      const body = res.body as Record<string, unknown>;
      assert.equal(body.id, fx.student.id);
      assert.equal(body.email, fx.student.email);
      assert.equal(body.role, 'STUDENT');
      assert.equal(body.schoolId, fx.schoolId);
      assert.equal(body.passwordHash, undefined);
    });

    it('rotates refresh tokens and rejects reuse of the old one', async () => {
      const loginRes = await api(server.baseUrl, 'POST', '/api/v1/auth/login', {
        body: { email: fx.student.email, password: fx.student.password },
      });
      // Nest default for @Post is 201
      assert.ok(loginRes.status === 200 || loginRes.status === 201);
      const loginBody = loginRes.body as {
        accessToken: string;
        refreshToken: string;
      };
      assert.ok(loginBody.accessToken);
      assert.ok(loginBody.refreshToken);

      const refreshRes = await api(
        server.baseUrl,
        'POST',
        '/api/v1/auth/refresh',
        { body: { refreshToken: loginBody.refreshToken } },
      );
      assert.ok(refreshRes.status === 200 || refreshRes.status === 201);
      const rotated = refreshRes.body as {
        accessToken: string;
        refreshToken: string;
        user: { id: string };
      };
      assert.ok(rotated.accessToken);
      assert.ok(rotated.refreshToken);
      assert.notEqual(rotated.refreshToken, loginBody.refreshToken);
      assert.equal(rotated.user.id, fx.student.id);

      const reuse = await api(server.baseUrl, 'POST', '/api/v1/auth/refresh', {
        body: { refreshToken: loginBody.refreshToken },
      });
      assert.equal(reuse.status, 401);

      const me = await api(server.baseUrl, 'GET', '/api/v1/auth/me', {
        token: rotated.accessToken,
      });
      assert.equal(me.status, 200);
      assert.equal((me.body as { id: string }).id, fx.student.id);
    });

    it('revokes a body refresh token on logout so reuse fails', async () => {
      const loginRes = await api(server.baseUrl, 'POST', '/api/v1/auth/login', {
        body: { email: fx.student.email, password: fx.student.password },
      });
      assert.ok(loginRes.status === 200 || loginRes.status === 201);
      const loginBody = loginRes.body as {
        accessToken: string;
        refreshToken: string;
      };
      assert.ok(loginBody.refreshToken);

      const logoutRes = await api(
        server.baseUrl,
        'POST',
        '/api/v1/auth/logout',
        { body: { refreshToken: loginBody.refreshToken } },
      );
      assert.ok(logoutRes.status === 200 || logoutRes.status === 201);
      assert.equal((logoutRes.body as { ok: boolean }).ok, true);

      const reuse = await api(server.baseUrl, 'POST', '/api/v1/auth/refresh', {
        body: { refreshToken: loginBody.refreshToken },
      });
      assert.equal(reuse.status, 401);
    });

    it('revokes refresh tokens when an admin resets the password', async () => {
      const loginRes = await api(server.baseUrl, 'POST', '/api/v1/auth/login', {
        body: { email: fx.student.email, password: fx.student.password },
      });
      assert.ok(loginRes.status === 200 || loginRes.status === 201);
      const loginBody = loginRes.body as { refreshToken: string };
      assert.ok(loginBody.refreshToken);

      const reset = await api(
        server.baseUrl,
        'PATCH',
        `/api/v1/users/${fx.student.id}`,
        {
          token: adminToken,
          body: { password: 'Password1' },
        },
      );
      assert.ok(reset.status === 200 || reset.status === 201);

      const reuse = await api(server.baseUrl, 'POST', '/api/v1/auth/refresh', {
        body: { refreshToken: loginBody.refreshToken },
      });
      assert.equal(reuse.status, 401);
    });
  });

  describe('admin timetable', () => {
    let sessionId: string;
    const startsAt = '2030-03-10T09:00:00.000Z';
    const endsAt = '2030-03-10T10:00:00.000Z';

    it('lets an admin add a class session', async () => {
      const res = await api(server.baseUrl, 'POST', '/api/v1/schedule', {
        token: adminToken,
        body: {
          classId: fx.classId,
          title: 'Morning Math',
          subject: 'Math',
          room: 'R1',
          startsAt,
          endsAt,
        },
      });
      assert.equal(res.status, 201);
      const body = res.body as Record<string, unknown>;
      assert.equal(body.classId, fx.classId);
      assert.equal(body.title, 'Morning Math');
      assert.equal(body.subject, 'Math');
      assert.equal(body.kind, 'LESSON');
      sessionId = body.id as string;
      assert.equal(typeof sessionId, 'string');
    });

    it('rejects invalid session ranges', async () => {
      const res = await api(server.baseUrl, 'POST', '/api/v1/schedule', {
        token: adminToken,
        body: {
          classId: fx.classId,
          title: 'Bad',
          subject: 'Math',
          startsAt: endsAt,
          endsAt: startsAt,
        },
      });
      assert.equal(res.status, 400);
    });

    it('lets the enrolled student see the session in their schedule', async () => {
      const res = await api(server.baseUrl, 'GET', '/api/v1/schedule', {
        token: studentToken,
        query: {
          from: '2030-03-10T00:00:00.000Z',
          to: '2030-03-11T00:00:00.000Z',
        },
      });
      assert.equal(res.status, 200);
      const body = res.body as {
        sessions: { id: string; title: string }[];
      };
      assert.ok(
        body.sessions.some(
          (s) => s.id === sessionId && s.title === 'Morning Math',
        ),
        'expected Morning Math session in student schedule',
      );
    });

    it('blocks a teacher with no class ownership from adding sessions', async () => {
      const res = await api(server.baseUrl, 'POST', '/api/v1/schedule', {
        token: outsiderToken,
        body: {
          classId: fx.classId,
          title: 'Intruder',
          subject: 'Math',
          startsAt: '2030-03-11T09:00:00.000Z',
          endsAt: '2030-03-11T10:00:00.000Z',
        },
      });
      assert.equal(res.status, 403);
    });

    it('lets an admin create a school-wide holiday', async () => {
      const res = await api(server.baseUrl, 'POST', '/api/v1/schedule/holidays', {
        token: adminToken,
        body: { date: '2030-12-25', name: 'Winter break' },
      });
      assert.equal(res.status, 201);
      const body = res.body as Record<string, unknown>;
      assert.equal(body.name, 'Winter break');
      assert.equal(body.classId, null);
      assert.equal(body.schoolId, fx.schoolId);
    });
  });

  describe('teacher lessons + homework + grading; student submission', () => {
    let courseId: string;
    let chapterId: string;
    let lessonId: string;
    let assignmentId: string;

    it('lets the class teacher create a course with chapter and lesson', async () => {
      const course = await api(server.baseUrl, 'POST', '/api/v1/courses', {
        token: teacherToken,
        body: {
          name: 'Math',
          description: 'Grade 5 math',
          classId: fx.classId,
        },
      });
      assert.equal(course.status, 201);
      const c = course.body as Record<string, unknown>;
      assert.equal(c.name, 'Math');
      assert.equal(c.classId, fx.classId);
      assert.equal(c.teacherId, fx.teacher.id);
      courseId = c.id as string;

      const chapter = await api(
        server.baseUrl,
        'POST',
        `/api/v1/courses/${courseId}/chapters`,
        { token: teacherToken, body: { title: 'Fractions' } },
      );
      assert.equal(chapter.status, 201);
      assert.equal((chapter.body as { title: string }).title, 'Fractions');
      chapterId = (chapter.body as { id: string }).id;

      const lesson = await api(
        server.baseUrl,
        'POST',
        `/api/v1/courses/chapters/${chapterId}/lessons`,
        {
          token: teacherToken,
          body: {
            title: 'Adding fractions',
            description: 'Like denominators',
          },
        },
      );
      assert.equal(lesson.status, 201);
      const l = lesson.body as Record<string, unknown>;
      assert.equal(l.title, 'Adding fractions');
      assert.equal(l.chapterId, chapterId);
      lessonId = l.id as string;
    });

    it('blocks students from creating courses', async () => {
      const res = await api(server.baseUrl, 'POST', '/api/v1/courses', {
        token: studentToken,
        body: { name: 'Hack', classId: fx.classId },
      });
      assert.equal(res.status, 403);
    });

    it('lets the teacher create a manually graded homework assignment', async () => {
      const res = await api(server.baseUrl, 'POST', '/api/v1/assignments', {
        token: teacherToken,
        body: {
          type: 'HOMEWORK',
          title: 'Fraction worksheet',
          subject: 'Math',
          classId: fx.classId,
          dueAt: '2030-03-20T23:59:00.000Z',
          description: 'Show your work',
          gradingMode: 'MANUAL',
          maxScore: 100,
        },
      });
      assert.equal(res.status, 201);
      const body = res.body as Record<string, unknown>;
      assignmentId = body.id as string;
      assert.equal(body.title, 'Fraction worksheet');
      assert.equal(body.gradingMode, 'MANUAL');
      assert.equal(body.maxScore, 100);
      assert.equal(body.classId, fx.classId);
      assert.equal(body.createdById, fx.teacher.id);
    });

    it('blocks students from creating assignments', async () => {
      const res = await api(server.baseUrl, 'POST', '/api/v1/assignments', {
        token: studentToken,
        body: {
          type: 'HOMEWORK',
          title: 'Nope',
          subject: 'Math',
          classId: fx.classId,
          dueAt: '2030-03-21T23:59:00.000Z',
        },
      });
      assert.equal(res.status, 403);
    });

    it('lets the student list and submit the homework', async () => {
      const list = await api(server.baseUrl, 'GET', '/api/v1/assignments', {
        token: studentToken,
      });
      assert.equal(list.status, 200);
      assert.ok(
        (
          list.body as {
            assignments: { id: string; done: boolean }[];
          }
        ).assignments.some((a) => a.id === assignmentId && a.done === false),
      );

      const submit = await api(
        server.baseUrl,
        'PATCH',
        `/api/v1/assignments/${assignmentId}/completion`,
        {
          token: studentToken,
          body: { done: true, submissionText: '1/2 + 1/2 = 1' },
        },
      );
      assert.equal(submit.status, 200);
      const body = submit.body as Record<string, unknown>;
      assert.equal(body.assignmentId, assignmentId);
      assert.equal(body.studentId, fx.student.id);
      assert.equal(body.done, true);
      assert.equal(body.submissionText, '1/2 + 1/2 = 1');
      assert.ok(body.submittedAt);
    });

    it('blocks the student from grading their own work', async () => {
      const res = await api(
        server.baseUrl,
        'PATCH',
        `/api/v1/assignments/${assignmentId}/grade`,
        {
          token: studentToken,
          body: { studentId: fx.student.id, score: 100 },
        },
      );
      assert.equal(res.status, 403);
    });

    it('lets the teacher grade the submission and the student see the score', async () => {
      const graded = await api(
        server.baseUrl,
        'PATCH',
        `/api/v1/assignments/${assignmentId}/grade`,
        {
          token: teacherToken,
          body: {
            studentId: fx.student.id,
            score: 95,
            feedback: 'Clear work',
          },
        },
      );
      assert.equal(graded.status, 200);
      const g = graded.body as Record<string, unknown>;
      assert.equal(g.studentId, fx.student.id);
      assert.equal(g.score, 95);
      assert.equal(g.feedback, 'Clear work');
      assert.equal(g.gradedById, fx.teacher.id);
      assert.equal(g.done, true);

      const detail = await api(
        server.baseUrl,
        'GET',
        `/api/v1/assignments/${assignmentId}`,
        { token: studentToken },
      );
      assert.equal(detail.status, 200);
      const d = detail.body as Record<string, unknown>;
      assert.equal(d.id, assignmentId);
      assert.equal(d.done, true);
      assert.equal(d.score, 95);
      assert.equal(d.feedback, 'Clear work');
    });

    it('rejects scores above maxScore', async () => {
      const res = await api(
        server.baseUrl,
        'PATCH',
        `/api/v1/assignments/${assignmentId}/grade`,
        {
          token: teacherToken,
          body: { studentId: fx.student.id, score: 101 },
        },
      );
      assert.equal(res.status, 400);
    });

    it('lets the teacher add a report-card grade the student can read', async () => {
      const created = await api(server.baseUrl, 'POST', '/api/v1/grades', {
        token: teacherToken,
        body: {
          classId: fx.classId,
          studentId: fx.student.id,
          subject: 'Math',
          score: 88,
          letter: 'B+',
          courseId,
        },
      });
      assert.equal(created.status, 201);
      const c = created.body as Record<string, unknown>;
      assert.equal(c.subject, 'Math');
      assert.equal(c.score, 88);
      assert.equal(c.letter, 'B+');
      assert.equal(c.studentId, fx.student.id);
      assert.equal(c.courseId, courseId);

      const list = await api(server.baseUrl, 'GET', '/api/v1/grades', {
        token: studentToken,
      });
      assert.equal(list.status, 200);
      assert.ok(
        (
          list.body as { grades: { id: string; score: number }[] }
        ).grades.some((g) => g.id === c.id && g.score === 88),
      );
    });

    it('keeps lesson id from curriculum setup', () => {
      assert.equal(typeof lessonId, 'string');
      assert.ok(lessonId.length > 0);
    });
  });

  describe('assignment + timetable edge cases', () => {
    let edgeAssignmentId: string;
    let quizAssignmentId: string;
    let questionId: string;
    let correctOptionId: string;
    let wrongOptionId: string;

    it('rejects empty lesson subject and foreign course on timetable', async () => {
      const emptySubject = await api(server.baseUrl, 'POST', '/api/v1/schedule', {
        token: adminToken,
        body: {
          classId: fx.classId,
          title: 'No subject',
          subject: '   ',
          startsAt: '2030-04-01T09:00:00.000Z',
          endsAt: '2030-04-01T10:00:00.000Z',
        },
      });
      assert.ok(
        emptySubject.status === 400,
        `expected 400 for empty subject, got ${emptySubject.status}`,
      );

      const foreignCourse = await api(server.baseUrl, 'POST', '/api/v1/schedule', {
        token: adminToken,
        body: {
          classId: fx.classId,
          title: 'Math',
          subject: 'Math',
          courseId: 'does-not-exist',
          startsAt: '2030-04-01T09:00:00.000Z',
          endsAt: '2030-04-01T10:00:00.000Z',
        },
      });
      assert.equal(foreignCourse.status, 403);
    });

    it('rejects duplicate school-wide holidays', async () => {
      const first = await api(server.baseUrl, 'POST', '/api/v1/schedule/holidays', {
        token: adminToken,
        body: { date: '2030-07-04', name: 'Independence' },
      });
      assert.equal(first.status, 201);

      const dup = await api(server.baseUrl, 'POST', '/api/v1/schedule/holidays', {
        token: adminToken,
        body: { date: '2030-07-04', name: 'Also Independence' },
      });
      assert.equal(dup.status, 409);
    });

    it('blocks unenrolled students from submitting homework', async () => {
      const created = await api(server.baseUrl, 'POST', '/api/v1/assignments', {
        token: teacherToken,
        body: {
          type: 'HOMEWORK',
          title: 'Edge homework',
          subject: 'Math',
          classId: fx.classId,
          dueAt: '2030-05-01T23:59:00.000Z',
          gradingMode: 'MANUAL',
          maxScore: 10,
        },
      });
      assert.equal(created.status, 201);
      edgeAssignmentId = (created.body as { id: string }).id;

      const blocked = await api(
        server.baseUrl,
        'PATCH',
        `/api/v1/assignments/${edgeAssignmentId}/completion`,
        {
          token: outsiderStudentToken,
          body: { done: true, submissionText: 'sneaky' },
        },
      );
      assert.equal(blocked.status, 403);
    });

    it('clears grade when student reopens a graded submission', async () => {
      await api(
        server.baseUrl,
        'PATCH',
        `/api/v1/assignments/${edgeAssignmentId}/completion`,
        {
          token: studentToken,
          body: { done: true, submissionText: 'first try' },
        },
      );
      await api(
        server.baseUrl,
        'PATCH',
        `/api/v1/assignments/${edgeAssignmentId}/grade`,
        {
          token: teacherToken,
          body: { studentId: fx.student.id, score: 8, feedback: 'ok' },
        },
      );

      const reopen = await api(
        server.baseUrl,
        'PATCH',
        `/api/v1/assignments/${edgeAssignmentId}/completion`,
        { token: studentToken, body: { done: false } },
      );
      assert.equal(reopen.status, 200);
      const body = reopen.body as Record<string, unknown>;
      assert.equal(body.done, false);
      assert.equal(body.score, null);
      assert.equal(body.feedback, null);
      assert.equal(body.gradedAt, null);
      assert.equal(body.submittedAt, null);

      const detail = await api(
        server.baseUrl,
        'GET',
        `/api/v1/assignments/${edgeAssignmentId}`,
        { token: studentToken },
      );
      assert.equal(detail.status, 200);
      assert.equal((detail.body as { score: unknown }).score, null);
      assert.equal((detail.body as { done: boolean }).done, false);
    });

    it('rejects grading AUTO quizzes manually and double quiz submit', async () => {
      const quiz = await api(server.baseUrl, 'POST', '/api/v1/assignments', {
        token: teacherToken,
        body: {
          type: 'TEST',
          title: 'Edge quiz',
          subject: 'Math',
          classId: fx.classId,
          dueAt: '2030-05-02T23:59:00.000Z',
          gradingMode: 'AUTO',
          maxRetries: 0,
        },
      });
      assert.equal(quiz.status, 201);
      quizAssignmentId = (quiz.body as { id: string }).id;

      const question = await api(
        server.baseUrl,
        'POST',
        `/api/v1/assignments/${quizAssignmentId}/questions`,
        {
          token: teacherToken,
          body: {
            type: 'MC',
            prompt: '2+2?',
            points: 1,
            options: [
              { label: '4', isCorrect: true },
              { label: '5', isCorrect: false },
            ],
          },
        },
      );
      assert.equal(question.status, 201);
      const q = question.body as {
        id: string;
        options: { id: string; label: string }[];
      };
      questionId = q.id;
      correctOptionId = q.options.find((o) => o.label === '4')!.id;
      wrongOptionId = q.options.find((o) => o.label === '5')!.id;

      const manualGrade = await api(
        server.baseUrl,
        'PATCH',
        `/api/v1/assignments/${quizAssignmentId}/grade`,
        {
          token: teacherToken,
          body: { studentId: fx.student.id, score: 1 },
        },
      );
      assert.equal(manualGrade.status, 400);

      const submit = await api(
        server.baseUrl,
        'POST',
        `/api/v1/assignments/${quizAssignmentId}/quiz/submit`,
        {
          token: studentToken,
          body: {
            answers: [{ questionId, optionId: correctOptionId }],
          },
        },
      );
      assert.equal(submit.status, 201);
      assert.equal((submit.body as { score: number }).score, 1);

      const again = await api(
        server.baseUrl,
        'POST',
        `/api/v1/assignments/${quizAssignmentId}/quiz/submit`,
        {
          token: studentToken,
          body: {
            answers: [{ questionId, optionId: wrongOptionId }],
          },
        },
      );
      assert.equal(again.status, 400);

      const unenrolled = await api(
        server.baseUrl,
        'POST',
        `/api/v1/assignments/${quizAssignmentId}/quiz/submit`,
        {
          token: outsiderStudentToken,
          body: {
            answers: [{ questionId, optionId: correctOptionId }],
          },
        },
      );
      assert.equal(unenrolled.status, 403);
    });

    it('rejects negative score via ValidationPipe', async () => {
      const res = await api(
        server.baseUrl,
        'PATCH',
        `/api/v1/assignments/${edgeAssignmentId}/grade`,
        {
          token: teacherToken,
          body: { studentId: fx.student.id, score: -3 },
        },
      );
      assert.equal(res.status, 400);
    });
  });

  describe('role + class/course isolation', () => {
    it('lets a linked parent read child assignments and grades with childId', async () => {
      const missing = await api(server.baseUrl, 'GET', '/api/v1/assignments', {
        token: parentToken,
      });
      assert.equal(missing.status, 403);

      const children = await api(server.baseUrl, 'GET', '/api/v1/classes/my-children', {
        token: parentToken,
      });
      assert.equal(children.status, 200);
      assert.ok(
        (children.body as { id: string }[]).some((c) => c.id === fx.student.id),
      );

      const list = await api(server.baseUrl, 'GET', '/api/v1/assignments', {
        token: parentToken,
        query: { childId: fx.student.id },
      });
      assert.equal(list.status, 200);
      assert.ok(
        Array.isArray(
          (list.body as { assignments: unknown[] }).assignments,
        ),
      );

      const grades = await api(server.baseUrl, 'GET', '/api/v1/grades', {
        token: parentToken,
        query: { childId: fx.student.id },
      });
      assert.equal(grades.status, 200);

      const unlinked = await api(server.baseUrl, 'GET', '/api/v1/assignments', {
        token: parentToken,
        query: { childId: fx.outsiderStudent.id },
      });
      assert.equal(unlinked.status, 403);
    });

    it('blocks outsider students from another class course/assignment detail', async () => {
      const courses = await api(server.baseUrl, 'GET', '/api/v1/courses', {
        token: teacherToken,
      });
      assert.equal(courses.status, 200);
      const courseId = (courses.body as { courses: { id: string }[] }).courses[0]
        ?.id;
      assert.ok(courseId);

      const deniedCourse = await api(
        server.baseUrl,
        'GET',
        `/api/v1/courses/${courseId}`,
        { token: outsiderStudentToken },
      );
      assert.equal(deniedCourse.status, 403);

      const assignments = await api(server.baseUrl, 'GET', '/api/v1/assignments', {
        token: teacherToken,
      });
      const assignmentId = (
        assignments.body as { assignments: { id: string }[] }
      ).assignments[0]?.id;
      assert.ok(assignmentId);

      const deniedHw = await api(
        server.baseUrl,
        'GET',
        `/api/v1/assignments/${assignmentId}`,
        { token: outsiderStudentToken },
      );
      assert.equal(deniedHw.status, 403);
    });

    it('blocks outsider teachers from reading owned-class assignments/courses', async () => {
      const courses = await api(server.baseUrl, 'GET', '/api/v1/courses', {
        token: teacherToken,
      });
      const courseId = (courses.body as { courses: { id: string }[] }).courses[0]
        ?.id;
      assert.ok(courseId);

      const denied = await api(
        server.baseUrl,
        'GET',
        `/api/v1/courses/${courseId}`,
        { token: outsiderToken },
      );
      assert.equal(denied.status, 403);

      const assignments = await api(server.baseUrl, 'GET', '/api/v1/assignments', {
        token: teacherToken,
      });
      const assignmentId = (
        assignments.body as { assignments: { id: string }[] }
      ).assignments[0]?.id;
      assert.ok(assignmentId);

      const deniedHw = await api(
        server.baseUrl,
        'GET',
        `/api/v1/assignments/${assignmentId}`,
        { token: outsiderToken },
      );
      assert.equal(deniedHw.status, 403);
    });

    it('blocks students from creating grades and schedule sessions', async () => {
      const grade = await api(server.baseUrl, 'POST', '/api/v1/grades', {
        token: studentToken,
        body: {
          classId: fx.classId,
          studentId: fx.student.id,
          subject: 'Math',
          score: 1,
        },
      });
      assert.equal(grade.status, 403);

      const session = await api(server.baseUrl, 'POST', '/api/v1/schedule', {
        token: studentToken,
        body: {
          classId: fx.classId,
          title: 'Hack',
          subject: 'Math',
          startsAt: '2030-06-01T09:00:00.000Z',
          endsAt: '2030-06-01T10:00:00.000Z',
        },
      });
      assert.equal(session.status, 403);
    });

    it('forces student grades list to self even with another studentId', async () => {
      const res = await api(server.baseUrl, 'GET', '/api/v1/grades', {
        token: studentToken,
        query: { studentId: fx.outsiderStudent.id },
      });
      assert.equal(res.status, 200);
      const rows = (res.body as { grades: { studentId: string }[] }).grades;
      assert.ok(rows.every((g) => g.studentId === fx.student.id));
    });
  });
});
