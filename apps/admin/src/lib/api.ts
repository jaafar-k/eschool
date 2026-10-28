/** Absolute API origin, or `/api/v1` for local Vite proxy. Bare hosts get https://. */
function resolveApiBase(raw: string | undefined): string {
  const v = (raw ?? '').trim();
  if (!v || v.startsWith('/')) return v || '/api/v1';
  const withScheme = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  return withScheme.replace(/\/$/, '');
}

const API_BASE = resolveApiBase(import.meta.env.VITE_API_URL);

export type User = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: 'ADMIN' | 'ORG_ADMIN' | 'TEACHER' | 'PARENT' | 'STUDENT';
  schoolId: string;
  phone?: string | null;
};

export type School = {
  id: string;
  name: string;
  timezone: string;
  logoUrl?: string | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
  code?: string | null;
  area?: string | null;
  organizationId?: string;
  organization?: { id: string; name: string };
  _count?: { users?: number; classes?: number; classGroups?: number };
};

export type BranchesResponse = {
  organization: { id: string; name: string };
  activeSchoolId: string;
  branches: School[];
};

export type ScheduleSessionKind = 'LESSON' | 'BREAK';

export type ScheduleSession = {
  id: string;
  classId: string;
  courseId?: string | null;
  kind: ScheduleSessionKind;
  title: string;
  subject: string;
  room: string;
  startsAt: string;
  endsAt: string;
  class?: {
    id: string;
    name: string;
    sectionCode?: string | null;
    group?: { id: string; name: string } | null;
  };
  course?: { id: string; name: string } | null;
};

export type ScheduleSessionInput = {
  classId: string;
  kind: ScheduleSessionKind;
  courseId?: string | null;
  title: string;
  subject?: string;
  room?: string;
  startsAt: string;
  endsAt: string;
};

export type ScheduleHoliday = {
  id: string;
  schoolId: string;
  classId: string | null;
  /** UTC midnight ISO; use the first 10 chars as the calendar date. */
  date: string;
  name: string;
  class?: { id: string; name: string } | null;
};

export type ScheduleHolidayInput = {
  /** YYYY-MM-DD */
  date: string;
  name: string;
  classId: string | null;
};

/** Short-lived access JWT — memory only (never localStorage). Refresh lives in httpOnly cookie. */
let accessToken: string | null = null;

/** Single-flight refresh so concurrent 401s share one /auth/refresh call. */
let refreshInFlight: Promise<boolean> | null = null;

export function getAccessToken() {
  return accessToken;
}

export function setAccessToken(token: string | null) {
  accessToken = token;
}

/** Drop legacy plaintext tokens from older builds. */
export function clearLegacyTokenStorage() {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
}

function clearSessionTokens() {
  accessToken = null;
  window.dispatchEvent(new CustomEvent('eschool:auth-expired'));
}

async function tryRefresh(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      // Cookie carries the refresh token; credentials required cross-origin.
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: '{}',
      });
      if (!res.ok) {
        clearSessionTokens();
        return false;
      }
      const body = (await res.json()) as { accessToken: string };
      accessToken = body.accessToken;
      return true;
    } catch {
      clearSessionTokens();
      return false;
    }
  })().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

/** Fetch with Bearer auth; on 401 rotates via refresh cookie and retries once. */
async function authorizedFetch(
  path: string,
  init: RequestInit = {},
  retried = false,
): Promise<Response> {
  const headers = new Headers(init.headers);
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  else headers.delete('Authorization');

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });
  // Only skip credential endpoints — /auth/me and the rest must refresh.
  const isCredentialPath =
    path === '/auth/login' ||
    path === '/auth/refresh' ||
    path === '/auth/logout';
  if (res.status === 401 && !retried && !isCredentialPath) {
    if (await tryRefresh()) {
      return authorizedFetch(path, init, true);
    }
  }
  return res;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await authorizedFetch(path, { ...options, headers });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const msg = Array.isArray(body.message)
      ? body.message.join(', ')
      : body.message;
    throw new Error(msg || `Request failed (${res.status})`);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export type CsvImportResult = {
  created: number;
  updated: number;
  skipped: number;
  errors: { row: number; message: string }[];
};

async function downloadCsv(path: string, filename: string) {
  const res = await authorizedFetch(path);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `Download failed (${res.status})`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

async function importCsvFile(path: string, file: File): Promise<CsvImportResult> {
  const form = new FormData();
  form.append('file', file);
  const res = await authorizedFetch(path, { method: 'POST', body: form });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `Import failed (${res.status})`);
  }
  return res.json();
}

export const api = {
  login: async (email: string, password: string) => {
    const res = await request<{
      accessToken: string;
      refreshToken: string;
      user: User;
    }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    // Refresh token is set as httpOnly cookie by the API — do not persist it.
    accessToken = res.accessToken;
    return res;
  },
  logout: async () => {
    try {
      await fetch(`${API_BASE}/auth/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: '{}',
      });
    } catch {
      // Clear local session even if the network call fails.
    }
    accessToken = null;
  },
  /** Boot: refresh via cookie (if any), then load /auth/me. */
  restoreSession: async () => {
    if (!accessToken) {
      const ok = await tryRefresh();
      if (!ok) throw new Error('Not authenticated');
    }
    return request<User>('/auth/me');
  },
  me: () => request<User>('/auth/me'),
  schools: {
    mine: () => request<School>('/schools/mine'),
    branches: () => request<BranchesResponse>('/schools'),
    createBranch: (data: {
      name: string;
      code?: string;
      area?: string;
      timezone?: string;
    }) =>
      request<School>('/schools', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    switchBranch: (schoolId: string) =>
      request<{ school: School; user: User }>('/schools/active', {
        method: 'POST',
        body: JSON.stringify({ schoolId }),
      }),
    updateMine: (data: Partial<School>) =>
      request<School>('/schools/mine', {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    uploadLogo: async (file: File) => {
      const form = new FormData();
      form.append('file', file);
      const res = await authorizedFetch('/schools/mine/logo', {
        method: 'POST',
        body: form,
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.message || `Upload failed (${res.status})`);
      }
      return res.json() as Promise<School>;
    },
    clearLogo: () =>
      request<School>('/schools/mine/logo', { method: 'DELETE' }),
  },
  stats: () =>
    request<{
      students: number;
      classes: number;
      attendanceToday: number;
      homeworkTomorrow: number;
      testsThisWeek: number;
      attention: {
        classesMissingAttendance: number;
        homeworkDueTomorrow: number;
        testsThisWeek: number;
        messagesToday: number;
        commentsToday: number;
      };
    }>('/dashboard/stats'),
  charts: () =>
    request<{
      usersByRole: { role: string; count: number }[];
      assignmentsByType: { type: string; count: number }[];
      assignmentsDueThisWeek: { type: string; count: number }[];
      attendanceTrend: {
        date: string;
        sessions: number;
        present: number;
        absent: number;
        late: number;
        excused: number;
      }[];
      gradesDistribution: { range: string; count: number }[];
      homeworkCompletion: { done: number; pending: number; total: number };
    }>('/dashboard/charts'),
  users: {
    list: (params?: {
      limit?: number;
      offset?: number;
      q?: string;
      role?: string;
      sort?: string;
      dir?: 'asc' | 'desc';
    }) => {
      const sp = new URLSearchParams();
      if (params?.limit != null) sp.set('limit', String(params.limit));
      if (params?.offset != null) sp.set('offset', String(params.offset));
      if (params?.q) sp.set('q', params.q);
      if (params?.role) sp.set('role', params.role);
      if (params?.sort) sp.set('sort', params.sort);
      if (params?.dir) sp.set('dir', params.dir);
      const qs = sp.toString();
      return request<{
        users: User[];
        total: number;
        hasMore: boolean;
        limit: number;
        offset: number;
      }>(`/users${qs ? `?${qs}` : ''}`);
    },
    /** Walk pages for form pickers that need a full role-scoped set. */
    listAll: async (params?: { role?: string; q?: string }) => {
      const all: User[] = [];
      const limit = 100;
      let offset = 0;
      for (let i = 0; i < 50; i++) {
        const page = await api.users.list({ ...params, limit, offset });
        all.push(...page.users);
        if (!page.hasMore) break;
        offset += limit;
      }
      return all;
    },
    get: (id: string) => request<User>(`/users/${id}`),
    create: (data: Record<string, unknown>) =>
      request<User>('/users', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: Record<string, unknown>) =>
      request<User>(`/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    remove: (id: string) => request(`/users/${id}`, { method: 'DELETE' }),
    bulkRemove: (ids: string[]) =>
      request('/users/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({ ids }),
      }),
    exportCsv: () => downloadCsv('/users/export', 'users.csv'),
    importCsv: (file: File) => importCsvFile('/users/import', file),
  },
  classes: {
    list: (params?: {
      limit?: number;
      offset?: number;
      q?: string;
      sort?: string;
      dir?: 'asc' | 'desc';
    }) => {
      const sp = new URLSearchParams();
      if (params?.limit != null) sp.set('limit', String(params.limit));
      if (params?.offset != null) sp.set('offset', String(params.offset));
      if (params?.q) sp.set('q', params.q);
      if (params?.sort) sp.set('sort', params.sort);
      if (params?.dir) sp.set('dir', params.dir);
      const qs = sp.toString();
      return request<{
        classes: {
          id: string;
          name: string;
          gradeLevel?: string;
          sectionCode?: string;
          groupId?: string;
          group?: { id: string; name: string; gradeLevel?: string };
          teacherId?: string;
          teacher?: { firstName: string; lastName: string };
          _count?: { enrollments: number };
        }[];
        total: number;
        hasMore: boolean;
        limit: number;
        offset: number;
      }>(`/classes${qs ? `?${qs}` : ''}`);
    },
    listAll: async (params?: { q?: string }) => {
      const all: Awaited<ReturnType<typeof api.classes.list>>['classes'] = [];
      const limit = 100;
      let offset = 0;
      for (let i = 0; i < 50; i++) {
        const page = await api.classes.list({ ...params, limit, offset });
        all.push(...page.classes);
        if (!page.hasMore) break;
        offset += limit;
      }
      return all;
    },
    get: (id: string) =>
      request<{
        id: string;
        name: string;
        gradeLevel?: string | null;
        sectionCode?: string | null;
        groupId?: string | null;
        teacherId?: string | null;
        group?: { id: string; name: string; gradeLevel?: string | null };
        teacher?: { id: string; firstName: string; lastName: string };
        enrollments?: {
          studentId: string;
          student: {
            id: string;
            firstName: string;
            lastName: string;
            email: string;
          };
        }[];
      }>(`/classes/${id}`),
    students: (classId: string) =>
      request<
        {
          id: string;
          firstName: string;
          lastName: string;
          email: string;
        }[]
      >(`/classes/${classId}/students`),
    progress: (classId: string, studentId: string) =>
      request<{
        student: {
          id: string;
          firstName: string;
          lastName: string;
          email: string;
        };
        class: { id: string; name: string };
        assignments: {
          id: string;
          type: string;
          title: string;
          subject?: string | null;
          dueAt: string;
          done: boolean;
          completionId: string | null;
        }[];
        grades: {
          id: string;
          score?: number | null;
          letter?: string | null;
          datedAt: string;
          course?: { id: string; name: string } | null;
          semester?: { id: string; name: string } | null;
        }[];
      }>(`/classes/${classId}/students/${studentId}/progress`),
    groups: (params?: { limit?: number; offset?: number; q?: string }) => {
      const sp = new URLSearchParams();
      if (params?.limit != null) sp.set('limit', String(params.limit));
      if (params?.offset != null) sp.set('offset', String(params.offset));
      if (params?.q) sp.set('q', params.q);
      const qs = sp.toString();
      return request<{
        groups: {
          id: string;
          name: string;
          gradeLevel?: string | null;
          sections: {
            id: string;
            name: string;
            sectionCode?: string;
            teacher?: { firstName: string; lastName: string };
            _count?: { enrollments: number };
          }[];
        }[];
        total: number;
        hasMore: boolean;
        limit: number;
        offset: number;
      }>(`/classes/groups${qs ? `?${qs}` : ''}`);
    },
    groupsAll: async (params?: { q?: string }) => {
      const all: Awaited<ReturnType<typeof api.classes.groups>>['groups'] = [];
      const limit = 100;
      let offset = 0;
      for (let i = 0; i < 50; i++) {
        const page = await api.classes.groups({ ...params, limit, offset });
        all.push(...page.groups);
        if (!page.hasMore) break;
        offset += limit;
      }
      return all;
    },
    createGroup: (data: Record<string, unknown>) =>
      request('/classes/groups', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    updateGroup: (id: string, data: Record<string, unknown>) =>
      request(`/classes/groups/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    create: (data: Record<string, unknown>) =>
      request('/classes', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: Record<string, unknown>) =>
      request(`/classes/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    remove: (id: string) => request(`/classes/${id}`, { method: 'DELETE' }),
    bulkRemove: (ids: string[]) =>
      request('/classes/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({ ids }),
      }),
    removeGroup: (id: string) =>
      request(`/classes/groups/${id}`, { method: 'DELETE' }),
    bulkRemoveGroups: (ids: string[]) =>
      request('/classes/groups/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({ ids }),
      }),
    enroll: (classId: string, studentId: string) =>
      request(`/classes/${classId}/enrollments`, {
        method: 'POST',
        body: JSON.stringify({ studentId }),
      }),
    unenroll: (classId: string, studentId: string) =>
      request(`/classes/${classId}/enrollments/${studentId}`, {
        method: 'DELETE',
      }),
    linkParent: (parentId: string, childId: string) =>
      request('/classes/parent-links', {
        method: 'POST',
        body: JSON.stringify({ parentId, childId }),
      }),
    exportEnrollmentsCsv: () =>
      downloadCsv('/classes/enrollments/export', 'enrollments.csv'),
    importEnrollmentsCsv: (file: File) =>
      importCsvFile('/classes/enrollments/import', file),
  },
  courses: {
    list: (params?: {
      limit?: number;
      offset?: number;
      q?: string;
      sort?: string;
      dir?: 'asc' | 'desc';
      childId?: string;
    }) => {
      const sp = new URLSearchParams();
      if (params?.limit != null) sp.set('limit', String(params.limit));
      if (params?.offset != null) sp.set('offset', String(params.offset));
      if (params?.q) sp.set('q', params.q);
      if (params?.sort) sp.set('sort', params.sort);
      if (params?.dir) sp.set('dir', params.dir);
      if (params?.childId) sp.set('childId', params.childId);
      const qs = sp.toString();
      return request<{
        courses: {
          id: string;
          name: string;
          description: string;
          classId: string;
          teacherId: string;
          teacher?: { id: string; firstName: string; lastName: string };
          class?: {
            id: string;
            name: string;
            sectionCode?: string | null;
            group?: { id: string; name: string } | null;
          };
          _count?: { chapters: number };
        }[];
        total: number;
        hasMore: boolean;
        limit: number;
        offset: number;
      }>(`/courses${qs ? `?${qs}` : ''}`);
    },
    listAll: async (params?: { q?: string; childId?: string }) => {
      const all: Awaited<ReturnType<typeof api.courses.list>>['courses'] = [];
      const limit = 100;
      let offset = 0;
      for (let i = 0; i < 50; i++) {
        const page = await api.courses.list({ ...params, limit, offset });
        all.push(...page.courses);
        if (!page.hasMore) break;
        offset += limit;
      }
      return all;
    },
    get: (id: string) =>
      request<{
        id: string;
        name: string;
        description: string;
        classId: string;
        teacherId: string;
        teacher?: { id: string; firstName: string; lastName: string };
        class?: {
          id: string;
          name: string;
          groupId?: string | null;
          group?: { id: string; name: string } | null;
        };
        siblingCourseCount?: number;
        siblingCourseIds?: string[];
        siblingCourses?: { id: string; classId: string; label: string }[];
        chapters?: {
          id: string;
          title: string;
          sortOrder: number;
          sectionCourseIds?: string[];
          sections?: { courseId: string; classId: string; label: string }[];
          lessons: {
            id: string;
            chapterId: string;
            title: string;
            description: string;
            sortOrder: number;
          }[];
        }[];
      }>(`/courses/${id}`),
    create: (data: Record<string, unknown>) =>
      request('/courses', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: Record<string, unknown>) =>
      request(`/courses/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    remove: (id: string) => request(`/courses/${id}`, { method: 'DELETE' }),
    bulkRemove: (ids: string[]) =>
      request('/courses/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({ ids }),
      }),
    addChapter: (
      courseId: string,
      data: {
        title: string;
        sortOrder?: number;
        sectionCourseIds?: string[];
      },
    ) =>
      request(`/courses/${courseId}/chapters`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    updateChapter: (
      chapterId: string,
      data: { title?: string; sortOrder?: number },
    ) =>
      request(`/courses/chapters/${chapterId}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    addLesson: (
      chapterId: string,
      data: {
        title: string;
        description?: string;
        sortOrder?: number;
        sectionCourseIds?: string[];
      },
    ) =>
      request(`/courses/chapters/${chapterId}/lessons`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    updateLesson: (
      lessonId: string,
      data: { title?: string; description?: string; sortOrder?: number },
    ) =>
      request(`/courses/lessons/${lessonId}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
  },
  attendance: {
    list: (params?: {
      limit?: number;
      offset?: number;
      classId?: string;
      date?: string;
      q?: string;
    }) => {
      const sp = new URLSearchParams();
      if (params?.limit != null) sp.set('limit', String(params.limit));
      if (params?.offset != null) sp.set('offset', String(params.offset));
      if (params?.classId) sp.set('classId', params.classId);
      if (params?.date) sp.set('date', params.date);
      if (params?.q) sp.set('q', params.q);
      const qs = sp.toString();
      return request<{
        sessions: {
          id: string;
          date: string;
          classId?: string;
          class?: { id?: string; name: string };
          records?: {
            studentId?: string;
            status: string;
            student: { firstName: string; lastName: string };
          }[];
        }[];
        total: number;
        hasMore: boolean;
        limit: number;
        offset: number;
      }>(`/attendance${qs ? `?${qs}` : ''}`);
    },
    create: (data: {
      classId: string;
      date: string;
      records: { studentId: string; status: string }[];
    }) =>
      request('/attendance/sessions', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    remove: (id: string) => request(`/attendance/${id}`, { method: 'DELETE' }),
    bulkRemove: (ids: string[]) =>
      request('/attendance/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({ ids }),
      }),
  },
  announcements: {
    list: (params?: {
      limit?: number;
      offset?: number;
      q?: string;
      classId?: string;
    }) => {
      const sp = new URLSearchParams();
      if (params?.limit != null) sp.set('limit', String(params.limit));
      if (params?.offset != null) sp.set('offset', String(params.offset));
      if (params?.q) sp.set('q', params.q);
      if (params?.classId) sp.set('classId', params.classId);
      const qs = sp.toString();
      return request<{
        announcements: {
          id: string;
          title: string;
          body: string;
          createdAt: string;
          class?: { name: string };
          author?: { firstName: string; lastName: string };
        }[];
        total: number;
        hasMore: boolean;
        limit: number;
        offset: number;
      }>(`/announcements${qs ? `?${qs}` : ''}`);
    },
    get: (id: string) =>
      request<{
        id: string;
        classId: string;
        title: string;
        body: string;
        createdAt: string;
        class?: { id: string; name: string };
        author?: { id: string; firstName: string; lastName: string };
      }>(`/announcements/${id}`),
    create: (data: Record<string, unknown>) =>
      request('/announcements', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: Record<string, unknown>) =>
      request(`/announcements/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    remove: (id: string) =>
      request(`/announcements/${id}`, { method: 'DELETE' }),
    bulkRemove: (ids: string[]) =>
      request('/announcements/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({ ids }),
      }),
  },
  comments: {
    moderation: (params?: {
      limit?: number;
      offset?: number;
      q?: string;
      visibility?: string;
      targetType?: string;
    }) => {
      const sp = new URLSearchParams();
      if (params?.limit != null) sp.set('limit', String(params.limit));
      if (params?.offset != null) sp.set('offset', String(params.offset));
      if (params?.q) sp.set('q', params.q);
      if (params?.visibility) sp.set('visibility', params.visibility);
      if (params?.targetType) sp.set('targetType', params.targetType);
      const qs = sp.toString();
      return request<{
        comments: {
          id: string;
          targetType: string;
          targetId: string;
          body: string;
          createdAt: string;
          hiddenAt?: string | null;
          targetLabel?: string;
          blockedHits?: string[];
          hasBlockedLanguage?: boolean;
          author?: {
            id: string;
            firstName: string;
            lastName: string;
            email?: string;
            role?: string;
          };
          hiddenBy?: {
            id: string;
            firstName: string;
            lastName: string;
          } | null;
        }[];
        total: number;
        hasMore: boolean;
        limit: number;
        offset: number;
      }>(`/comments/moderation${qs ? `?${qs}` : ''}`);
    },
    blockedWords: () =>
      request<{ en: string[]; fr: string[]; ar: string[] }>(
        '/comments/moderation/blocked-words',
      ),
    addBlockedWord: (lang: string, word: string) =>
      request<{ en: string[]; fr: string[]; ar: string[] }>(
        '/comments/moderation/blocked-words',
        {
          method: 'POST',
          body: JSON.stringify({ lang, word }),
        },
      ),
    removeBlockedWord: (lang: string, word: string) =>
      request<{ en: string[]; fr: string[]; ar: string[] }>(
        `/comments/moderation/blocked-words?lang=${encodeURIComponent(lang)}&word=${encodeURIComponent(word)}`,
        { method: 'DELETE' },
      ),
    setVisibility: (id: string, hidden: boolean) =>
      request(`/comments/${id}/visibility`, {
        method: 'PATCH',
        body: JSON.stringify({ hidden }),
      }),
    remove: (id: string) =>
      request(`/comments/${id}`, { method: 'DELETE' }),
  },
  messages: {
    moderation: (params?: {
      limit?: number;
      offset?: number;
      q?: string;
      visibility?: string;
    }) => {
      const sp = new URLSearchParams();
      if (params?.limit != null) sp.set('limit', String(params.limit));
      if (params?.offset != null) sp.set('offset', String(params.offset));
      if (params?.q) sp.set('q', params.q);
      if (params?.visibility) sp.set('visibility', params.visibility);
      const qs = sp.toString();
      return request<{
        messages: {
          id: string;
          body: string;
          createdAt: string;
          hiddenAt?: string | null;
          conversationId: string;
          blockedHits?: string[];
          hasBlockedLanguage?: boolean;
          sender?: {
            id: string;
            firstName: string;
            lastName: string;
            email?: string;
            role?: string;
          };
          peer?: {
            id: string;
            firstName: string;
            lastName: string;
            email?: string;
            role?: string;
          };
          hiddenBy?: {
            id: string;
            firstName: string;
            lastName: string;
          } | null;
        }[];
        total: number;
        hasMore: boolean;
        limit: number;
        offset: number;
      }>(`/messages/moderation${qs ? `?${qs}` : ''}`);
    },
    blockedWords: () =>
      request<{ en: string[]; fr: string[]; ar: string[] }>(
        '/messages/moderation/blocked-words',
      ),
    addBlockedWord: (lang: string, word: string) =>
      request<{ en: string[]; fr: string[]; ar: string[] }>(
        '/messages/moderation/blocked-words',
        {
          method: 'POST',
          body: JSON.stringify({ lang, word }),
        },
      ),
    removeBlockedWord: (lang: string, word: string) =>
      request<{ en: string[]; fr: string[]; ar: string[] }>(
        `/messages/moderation/blocked-words?lang=${encodeURIComponent(lang)}&word=${encodeURIComponent(word)}`,
        { method: 'DELETE' },
      ),
    setVisibility: (id: string, hidden: boolean) =>
      request(`/messages/${id}/visibility`, {
        method: 'PATCH',
        body: JSON.stringify({ hidden }),
      }),
    remove: (id: string) =>
      request(`/messages/${id}`, { method: 'DELETE' }),
  },
  grades: {
    list: (params?: {
      limit?: number;
      offset?: number;
      classId?: string;
      studentId?: string;
      childId?: string;
      q?: string;
    }) => {
      const sp = new URLSearchParams();
      if (params?.limit != null) sp.set('limit', String(params.limit));
      if (params?.offset != null) sp.set('offset', String(params.offset));
      if (params?.classId) sp.set('classId', params.classId);
      if (params?.studentId) sp.set('studentId', params.studentId);
      if (params?.childId) sp.set('childId', params.childId);
      if (params?.q) sp.set('q', params.q);
      const qs = sp.toString();
      return request<{
        grades: unknown[];
        total: number;
        hasMore: boolean;
        limit: number;
        offset: number;
      }>(`/grades${qs ? `?${qs}` : ''}`);
    },
    listStudents: (params?: {
      limit?: number;
      offset?: number;
      q?: string;
      sort?: string;
      dir?: 'asc' | 'desc';
    }) => {
      const sp = new URLSearchParams();
      if (params?.limit != null) sp.set('limit', String(params.limit));
      if (params?.offset != null) sp.set('offset', String(params.offset));
      if (params?.q) sp.set('q', params.q);
      if (params?.sort) sp.set('sort', params.sort);
      if (params?.dir) sp.set('dir', params.dir);
      const qs = sp.toString();
      return request<{
        students: {
          id: string;
          firstName: string;
          lastName: string;
          email: string;
          gradeCount: number;
          primaryClass: {
            id: string;
            name: string;
            sectionCode?: string | null;
            group?: { id: string; name: string } | null;
          } | null;
          classes: {
            id: string;
            name: string;
            sectionCode?: string | null;
            group?: { id: string; name: string } | null;
          }[];
        }[];
        total: number;
        hasMore: boolean;
        limit: number;
        offset: number;
      }>(`/grades/students${qs ? `?${qs}` : ''}`);
    },
    studentSheet: (studentId: string, classId?: string) => {
      const q = classId ? `?classId=${encodeURIComponent(classId)}` : '';
      return request<{
        student: {
          id: string;
          firstName: string;
          lastName: string;
          email: string;
        };
        class: {
          id: string;
          name: string;
          sectionCode?: string | null;
          group?: { id: string; name: string } | null;
        };
        classes: {
          id: string;
          name: string;
          sectionCode?: string | null;
          group?: { id: string; name: string } | null;
        }[];
        courses: {
          id: string;
          name: string;
          teacher?: { id: string; firstName: string; lastName: string };
        }[];
        semesters: { id: string; name: string; sortOrder: number }[];
        cells: {
          courseId: string;
          semesterId: string;
          grade: {
            id: string;
            score: number | null;
            letter: string | null;
            subject: string;
            datedAt: string;
          } | null;
        }[];
        totals: {
          bySemester: {
            semesterId: string;
            average: number | null;
            count: number;
          }[];
          overall: number | null;
          overallCount: number;
        };
      }>(`/grades/students/${studentId}/sheet${q}`);
    },
    get: (id: string) =>
      request<{
        id: string;
        classId: string;
        studentId: string;
        subject: string;
        score?: number | null;
        letter?: string | null;
        courseId?: string | null;
        semesterId?: string | null;
        datedAt: string;
        student?: { id: string; firstName: string; lastName: string };
        class?: { id: string; name: string };
        course?: { id: string; name: string } | null;
        semester?: { id: string; name: string } | null;
      }>(`/grades/${id}`),
    create: (data: Record<string, unknown>) =>
      request('/grades', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: Record<string, unknown>) =>
      request(`/grades/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    remove: (id: string) => request(`/grades/${id}`, { method: 'DELETE' }),
    bulkRemove: (ids: string[]) =>
      request('/grades/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({ ids }),
      }),
    exportCsv: () => downloadCsv('/grades/export', 'grades.csv'),
    importCsv: (file: File) => importCsvFile('/grades/import', file),
  },
  semesters: {
    list: () =>
      request<
        {
          id: string;
          name: string;
          sortOrder: number;
          startsAt?: string | null;
          endsAt?: string | null;
        }[]
      >('/semesters'),
    create: (data: Record<string, unknown>) =>
      request('/semesters', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: Record<string, unknown>) =>
      request(`/semesters/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    remove: (id: string) =>
      request(`/semesters/${id}`, { method: 'DELETE' }),
    bulkRemove: (ids: string[]) =>
      request('/semesters/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({ ids }),
      }),
  },
  assignments: {
    list: (params?: string | Record<string, string | number | undefined>) => {
      let qs = '';
      if (typeof params === 'string') {
        qs = params;
      } else if (params) {
        const sp = new URLSearchParams();
        for (const [k, v] of Object.entries(params)) {
          if (v != null && v !== '') sp.set(k, String(v));
        }
        qs = sp.toString();
      }
      return request<{
        assignments: {
          id: string;
          type: string;
          title: string;
          subject: string;
          dueAt: string;
          description?: string;
          expectedMinutes?: number | null;
          class?: { name: string };
        }[];
        total: number;
        hasMore: boolean;
        limit: number;
        offset: number;
      }>(`/assignments${qs ? `?${qs}` : ''}`);
    },
    get: (id: string) =>
      request<{
        id: string;
        type: string;
        title: string;
        description: string;
        subject: string;
        dueAt: string;
        expectedMinutes?: number | null;
        gradingMode?: 'NONE' | 'MANUAL' | 'AUTO' | 'MIXED';
        maxScore?: number | null;
        maxRetries?: number;
        classId: string;
        class?: { id: string; name: string; group?: { name: string } | null };
        createdBy?: { id: string; firstName: string; lastName: string };
        steps: {
          id: string;
          assignmentId: string;
          body: string;
          sortOrder: number;
        }[];
      }>(`/assignments/${id}`),
    students: (id: string) =>
      request<
        {
          student: {
            id: string;
            firstName: string;
            lastName: string;
            email: string;
          };
          done: boolean;
          submissionId: string | null;
          submissionText?: string | null;
          submittedAt?: string | null;
          score?: number | null;
          feedback?: string | null;
          gradedAt?: string | null;
          updatedAt: string | null;
        }[]
      >(`/assignments/${id}/students`),
    create: (data: Record<string, unknown>) =>
      request<{ id: string }>('/assignments', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: Record<string, unknown>) =>
      request(`/assignments/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    remove: (id: string) =>
      request(`/assignments/${id}`, { method: 'DELETE' }),
    bulkRemove: (ids: string[]) =>
      request('/assignments/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({ ids }),
      }),
    addStep: (id: string, data: { body: string; sortOrder?: number }) =>
      request(`/assignments/${id}/steps`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    updateStep: (
      stepId: string,
      data: { body?: string; sortOrder?: number },
    ) =>
      request(`/assignments/steps/${stepId}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    removeStep: (stepId: string) =>
      request(`/assignments/steps/${stepId}`, { method: 'DELETE' }),
    setCompletion: (
      id: string,
      data: { done?: boolean; studentId: string; submissionText?: string | null },
    ) =>
      request(`/assignments/${id}/completion`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    grade: (
      id: string,
      data: {
        studentId: string;
        score: number | null;
        feedback?: string | null;
      },
    ) =>
      request(`/assignments/${id}/grade`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
  },
  schedule: {
    list: (params?: string) =>
      request<{
        range: string;
        date: string;
        from: string;
        to: string;
        sessions: ScheduleSession[];
        days: { date: string; sessions: ScheduleSession[] }[];
        total?: number;
        hasMore?: boolean;
        limit?: number;
        offset?: number;
      }>(`/schedule${params ? `?${params}` : ''}`),
    get: (id: string) => request<ScheduleSession>(`/schedule/${id}`),
    create: (data: ScheduleSessionInput) =>
      request<ScheduleSession>('/schedule', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: Partial<ScheduleSessionInput>) =>
      request<ScheduleSession>(`/schedule/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    remove: (id: string) => request(`/schedule/${id}`, { method: 'DELETE' }),
    bulkRemove: (ids: string[]) =>
      request('/schedule/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({ ids }),
      }),
    holidays: {
      /** from/to are YYYY-MM-DD (inclusive); classId adds that section's holidays. */
      list: (from: string, to: string, classId?: string) => {
        const q = new URLSearchParams({ from, to });
        if (classId) q.set('classId', classId);
        return request<ScheduleHoliday[]>(`/schedule/holidays?${q}`);
      },
      create: (data: ScheduleHolidayInput) =>
        request<ScheduleHoliday>('/schedule/holidays', {
          method: 'POST',
          body: JSON.stringify(data),
        }),
      update: (id: string, data: Partial<ScheduleHolidayInput>) =>
        request<ScheduleHoliday>(`/schedule/holidays/${id}`, {
          method: 'PATCH',
          body: JSON.stringify(data),
        }),
      remove: (id: string) =>
        request(`/schedule/holidays/${id}`, { method: 'DELETE' }),
    },
  },
  attachments: {
    list: (
      targetType: string,
      targetId: string,
      params?: { limit?: number; offset?: number },
    ) => {
      const sp = new URLSearchParams({ targetType, targetId });
      if (params?.limit != null) sp.set('limit', String(params.limit));
      if (params?.offset != null) sp.set('offset', String(params.offset));
      return request<{
        attachments: {
          id: string;
          filename: string;
          mimeType: string;
          size: number;
          createdAt: string;
        }[];
        total: number;
        hasMore: boolean;
        limit: number;
        offset: number;
      }>(`/attachments?${sp}`);
    },
    upload: async (
      file: File,
      fields: {
        targetType: string;
        targetId?: string;
        assignmentId?: string;
        studentId?: string;
      },
    ) => {
      const form = new FormData();
      form.append('file', file);
      form.append('targetType', fields.targetType);
      if (fields.targetId) form.append('targetId', fields.targetId);
      if (fields.assignmentId) form.append('assignmentId', fields.assignmentId);
      if (fields.studentId) form.append('studentId', fields.studentId);
      const res = await authorizedFetch('/attachments', {
        method: 'POST',
        body: form,
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.message || `Upload failed (${res.status})`);
      }
      return res.json();
    },
    remove: (id: string) =>
      request(`/attachments/${id}`, { method: 'DELETE' }),
    downloadUrl: (id: string) => `${API_BASE}/attachments/${id}/download`,
  },
  auditLogs: {
    list: (params?: {
      limit?: number;
      offset?: number;
      q?: string;
      entityType?: string;
      action?: string;
    }) => {
      const sp = new URLSearchParams();
      if (params?.limit != null) sp.set('limit', String(params.limit));
      if (params?.offset != null) sp.set('offset', String(params.offset));
      if (params?.q) sp.set('q', params.q);
      if (params?.entityType) sp.set('entityType', params.entityType);
      if (params?.action) sp.set('action', params.action);
      const qs = sp.toString();
      return request<{
        logs: {
          id: string;
          action: string;
          entityType: string;
          entityId?: string | null;
          summary: string;
          metadata?: unknown;
          createdAt: string;
          actor?: {
            id: string;
            firstName: string;
            lastName: string;
            email?: string;
            role?: string;
          } | null;
        }[];
        total: number;
        hasMore: boolean;
        limit: number;
        offset: number;
      }>(`/audit-logs${qs ? `?${qs}` : ''}`);
    },
  },
};
