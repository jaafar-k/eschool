import './e2e-env.js';
import { spawn, type ChildProcessWithoutNullStreams } from 'child_process';
import { execSync } from 'child_process';
import * as path from 'path';
import * as net from 'net';
import * as bcrypt from 'bcryptjs';
import { Role } from '../src/prisma/enums.js';
import { newId } from '../src/prisma/ids.js';
import { db } from '../prisma/create-client.js';

const API_ROOT = path.join(import.meta.dirname, '..');

export type WorkflowFixtures = {
  schoolId: string;
  classId: string;
  admin: { id: string; email: string; password: string };
  teacher: { id: string; email: string; password: string };
  student: { id: string; email: string; password: string };
  /** Same school, not enrolled in classId - for enrollment edge cases */
  outsiderStudent: { id: string; email: string; password: string };
  outsiderTeacher: { id: string; email: string; password: string };
  parent: { id: string; email: string; password: string };
};

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, () => {
      const addr = s.address();
      if (!addr || typeof addr === 'string') {
        s.close();
        reject(new Error('Could not allocate port'));
        return;
      }
      const { port } = addr;
      s.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

/** Sync schema (no reset) then wipe rows - never touches production/dev.db. */
export async function resetWorkflowDb(): Promise<WorkflowFixtures> {
  execSync('npx prisma db update', {
    cwd: API_ROOT,
    env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL! },
    stdio: 'pipe',
  });

  const password = 'Password1';
  const passwordHash = await bcrypt.hash(password, 4);

  try {
    await db.orm.Attachment.deleteAll();
    await db.orm.Comment.deleteAll();
    await db.orm.QuizAnswer.deleteAll();
    await db.orm.QuizOption.deleteAll();
    await db.orm.QuizQuestion.deleteAll();
    await db.orm.AssignmentStep.deleteAll();
    await db.orm.Lesson.deleteAll();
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

    const organization = await db.orm.Organization.create({
      id: newId(),
      name: 'E2E Academy',
    });
    const school = await db.orm.School.create({
      id: newId(),
      organizationId: organization.id,
      name: 'E2E Primary',
      code: 'E2E',
      area: 'Test',
      timezone: 'UTC',
    });

    const admin = await db.orm.User.create({
      id: newId(),
      email: 'e2e-admin@eschool.test',
      passwordHash,
      firstName: 'Ada',
      lastName: 'Admin',
      role: Role.ADMIN,
      schoolId: school.id,
    });

    const teacher = await db.orm.User.create({
      id: newId(),
      email: 'e2e-teacher@eschool.test',
      passwordHash,
      firstName: 'Terry',
      lastName: 'Teacher',
      role: Role.TEACHER,
      schoolId: school.id,
    });

    const outsiderTeacher = await db.orm.User.create({
      id: newId(),
      email: 'e2e-outsider@eschool.test',
      passwordHash,
      firstName: 'Other',
      lastName: 'Teacher',
      role: Role.TEACHER,
      schoolId: school.id,
    });

    const student = await db.orm.User.create({
      id: newId(),
      email: 'e2e-student@eschool.test',
      passwordHash,
      firstName: 'Sam',
      lastName: 'Student',
      role: Role.STUDENT,
      schoolId: school.id,
    });

    const outsiderStudent = await db.orm.User.create({
      id: newId(),
      email: 'e2e-outsider-student@eschool.test',
      passwordHash,
      firstName: 'Una',
      lastName: 'Enrolled',
      role: Role.STUDENT,
      schoolId: school.id,
    });

    const parent = await db.orm.User.create({
      id: newId(),
      email: 'e2e-parent@eschool.test',
      passwordHash,
      firstName: 'Pat',
      lastName: 'Parent',
      role: Role.PARENT,
      schoolId: school.id,
    });

    const group = await db.orm.ClassGroup.create({
      id: newId(),
      schoolId: school.id,
      name: 'Grade 5',
      sortOrder: 5,
    });

    const classroom = await db.orm.ClassRoom.create({
      id: newId(),
      schoolId: school.id,
      groupId: group.id,
      name: '5-A',
      sectionCode: 'A',
      teacherId: teacher.id,
    });

    await db.orm.Enrollment.create({
      id: newId(),
      classId: classroom.id,
      studentId: student.id,
    });

    await db.orm.ParentLink.create({
      id: newId(),
      parentId: parent.id,
      childId: student.id,
    });

    return {
      schoolId: school.id,
      classId: classroom.id,
      admin: { id: admin.id, email: admin.email, password },
      teacher: { id: teacher.id, email: teacher.email, password },
      student: { id: student.id, email: student.email, password },
      outsiderStudent: {
        id: outsiderStudent.id,
        email: outsiderStudent.email,
        password,
      },
      outsiderTeacher: {
        id: outsiderTeacher.id,
        email: outsiderTeacher.email,
        password,
      },
      parent: { id: parent.id, email: parent.email, password },
    };
  } finally {
    await db.close();
  }
}

export type RunningServer = {
  baseUrl: string;
  stop: () => Promise<void>;
};

/** Build (if needed) and start dist/main against the e2e DB. */
export async function startE2eServer(): Promise<RunningServer> {
  execSync('npx nest build', { cwd: API_ROOT, stdio: 'pipe' });

  const port = await freePort();
  const mainJs = path.join(API_ROOT, 'dist', 'main.js');
  const child: ChildProcessWithoutNullStreams = spawn(
    process.execPath,
    [mainJs],
    {
      cwd: API_ROOT,
      env: {
        ...process.env,
        PORT: String(port),
        DATABASE_URL: process.env.DATABASE_URL!,
        JWT_SECRET: process.env.JWT_SECRET!,
        JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );

  const logs: string[] = [];
  child.stdout.on('data', (b) => logs.push(String(b)));
  child.stderr.on('data', (b) => logs.push(String(b)));

  const baseUrl = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 30_000;
  let ready = false;
  while (Date.now() < deadline) {
    if (child.exitCode != null) {
      throw new Error(
        `API exited early (${child.exitCode}): ${logs.join('')}`,
      );
    }
    try {
      const res = await fetch(`${baseUrl}/api/v1/auth/me`);
      // 401 means the HTTP server is up
      if (res.status === 401 || res.status === 200) {
        ready = true;
        break;
      }
    } catch {
      // not listening yet
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  if (!ready) {
    child.kill('SIGTERM');
    throw new Error(`API failed to become ready: ${logs.join('')}`);
  }

  return {
    baseUrl,
    stop: async () => {
      if (child.exitCode != null) return;
      child.kill('SIGTERM');
      await new Promise<void>((resolve) => {
        const t = setTimeout(() => {
          child.kill('SIGKILL');
          resolve();
        }, 5000);
        child.on('exit', () => {
          clearTimeout(t);
          resolve();
        });
      });
    },
  };
}

export async function login(
  baseUrl: string,
  email: string,
  password: string,
): Promise<string> {
  const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      `Login failed for ${email}: ${res.status} ${JSON.stringify(body)}`,
    );
  }
  if (!body?.accessToken) {
    throw new Error(`Login response missing accessToken for ${email}`);
  }
  return body.accessToken as string;
}

export async function api(
  baseUrl: string,
  method: string,
  pathName: string,
  opts: { token?: string; body?: unknown; query?: Record<string, string> } = {},
) {
  const url = new URL(pathName, baseUrl);
  if (opts.query) {
    for (const [k, v] of Object.entries(opts.query)) url.searchParams.set(k, v);
  }
  const res = await fetch(url, {
    method,
    headers: {
      ...(opts.body !== undefined
        ? { 'content-type': 'application/json' }
        : {}),
      ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let body: unknown = text;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    // keep text
  }
  return { status: res.status, body };
}
