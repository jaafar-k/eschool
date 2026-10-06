import './e2e-env';
import { spawn, type ChildProcessWithoutNullStreams } from 'child_process';
import { execSync } from 'child_process';
import * as path from 'path';
import * as net from 'net';
import * as bcrypt from 'bcryptjs';
import { PrismaClient, Role } from '@prisma/client';

const API_ROOT = path.join(__dirname, '..');

export type WorkflowFixtures = {
  schoolId: string;
  classId: string;
  admin: { id: string; email: string; password: string };
  teacher: { id: string; email: string; password: string };
  student: { id: string; email: string; password: string };
  /** Same school, not enrolled in classId — for enrollment edge cases */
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

/** Sync schema (no reset) then wipe rows — never touches production/dev.db. */
export async function resetWorkflowDb(): Promise<WorkflowFixtures> {
  execSync('npx prisma db push --skip-generate', {
    cwd: API_ROOT,
    env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL! },
    stdio: 'pipe',
  });

  const prisma = new PrismaClient();
  const password = 'Password1';
  const passwordHash = await bcrypt.hash(password, 4);

  try {
    await prisma.attachment.deleteMany();
    await prisma.comment.deleteMany();
    await prisma.quizAnswer.deleteMany();
    await prisma.quizOption.deleteMany();
    await prisma.quizQuestion.deleteMany();
    await prisma.assignmentStep.deleteMany();
    await prisma.lesson.deleteMany();
    await prisma.chapter.deleteMany();
    await prisma.scheduleSession.deleteMany();
    await prisma.scheduleHoliday.deleteMany();
    await prisma.course.deleteMany();
    await prisma.assignmentCompletion.deleteMany();
    await prisma.assignment.deleteMany();
    await prisma.gradeEntry.deleteMany();
    await prisma.semester.deleteMany();
    await prisma.announcement.deleteMany();
    await prisma.attendanceRecord.deleteMany();
    await prisma.attendanceSession.deleteMany();
    await prisma.message.deleteMany();
    await prisma.conversation.deleteMany();
    await prisma.enrollment.deleteMany();
    await prisma.parentLink.deleteMany();
    await prisma.refreshToken.deleteMany();
    await prisma.auditLog.deleteMany();
    await prisma.classRoom.deleteMany();
    await prisma.classGroup.deleteMany();
    await prisma.user.deleteMany();
    await prisma.school.deleteMany();
    await prisma.organization.deleteMany();

    const organization = await prisma.organization.create({
      data: { name: 'E2E Academy' },
    });
    const school = await prisma.school.create({
      data: {
        organizationId: organization.id,
        name: 'E2E Primary',
        code: 'E2E',
        area: 'Test',
        timezone: 'UTC',
      },
    });

    const admin = await prisma.user.create({
      data: {
        email: 'e2e-admin@eschool.test',
        passwordHash,
        firstName: 'Ada',
        lastName: 'Admin',
        role: Role.ADMIN,
        schoolId: school.id,
      },
    });

    const teacher = await prisma.user.create({
      data: {
        email: 'e2e-teacher@eschool.test',
        passwordHash,
        firstName: 'Terry',
        lastName: 'Teacher',
        role: Role.TEACHER,
        schoolId: school.id,
      },
    });

    const outsiderTeacher = await prisma.user.create({
      data: {
        email: 'e2e-outsider@eschool.test',
        passwordHash,
        firstName: 'Other',
        lastName: 'Teacher',
        role: Role.TEACHER,
        schoolId: school.id,
      },
    });

    const student = await prisma.user.create({
      data: {
        email: 'e2e-student@eschool.test',
        passwordHash,
        firstName: 'Sam',
        lastName: 'Student',
        role: Role.STUDENT,
        schoolId: school.id,
      },
    });

    const outsiderStudent = await prisma.user.create({
      data: {
        email: 'e2e-outsider-student@eschool.test',
        passwordHash,
        firstName: 'Una',
        lastName: 'Enrolled',
        role: Role.STUDENT,
        schoolId: school.id,
      },
    });

    const parent = await prisma.user.create({
      data: {
        email: 'e2e-parent@eschool.test',
        passwordHash,
        firstName: 'Pat',
        lastName: 'Parent',
        role: Role.PARENT,
        schoolId: school.id,
      },
    });

    const group = await prisma.classGroup.create({
      data: {
        schoolId: school.id,
        name: 'Grade 5',
        sortOrder: 5,
      },
    });

    const classroom = await prisma.classRoom.create({
      data: {
        schoolId: school.id,
        groupId: group.id,
        name: '5-A',
        sectionCode: 'A',
        teacherId: teacher.id,
      },
    });

    await prisma.enrollment.create({
      data: { classId: classroom.id, studentId: student.id },
    });

    await prisma.parentLink.create({
      data: { parentId: parent.id, childId: student.id },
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
    await prisma.$disconnect();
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
