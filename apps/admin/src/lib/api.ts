const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

export type User = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: 'ADMIN' | 'TEACHER' | 'PARENT' | 'STUDENT';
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
};

function authHeaders(): HeadersInit {
  const token = localStorage.getItem('accessToken');
  return token
    ? { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
    : { 'Content-Type': 'application/json' };
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { ...authHeaders(), ...options.headers },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `Request failed (${res.status})`);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  login: (email: string, password: string) =>
    request<{ accessToken: string; refreshToken: string; user: User }>(
      '/auth/login',
      { method: 'POST', body: JSON.stringify({ email, password }) },
    ),
  me: () => request<User>('/auth/me'),
  schools: {
    mine: () => request<School>('/schools/mine'),
    updateMine: (data: Partial<School>) =>
      request<School>('/schools/mine', {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
  },
  stats: () =>
    request<{
      students: number;
      classes: number;
      attendanceToday: number;
      homeworkTomorrow: number;
      testsThisWeek: number;
    }>('/dashboard/stats'),
  users: {
    list: () => request<User[]>('/users'),
    create: (data: Record<string, unknown>) =>
      request<User>('/users', { method: 'POST', body: JSON.stringify(data) }),
  },
  classes: {
    list: () =>
      request<
        {
          id: string;
          name: string;
          gradeLevel?: string;
          sectionCode?: string;
          groupId?: string;
          group?: { id: string; name: string; gradeLevel?: string };
          teacherId?: string;
          teacher?: { firstName: string; lastName: string };
          _count?: { enrollments: number };
        }[]
      >('/classes'),
    groups: () =>
      request<
        {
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
        }[]
      >('/classes/groups'),
    createGroup: (data: Record<string, unknown>) =>
      request('/classes/groups', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    create: (data: Record<string, unknown>) =>
      request('/classes', { method: 'POST', body: JSON.stringify(data) }),
    enroll: (classId: string, studentId: string) =>
      request(`/classes/${classId}/enrollments`, {
        method: 'POST',
        body: JSON.stringify({ studentId }),
      }),
    linkParent: (parentId: string, childId: string) =>
      request('/classes/parent-links', {
        method: 'POST',
        body: JSON.stringify({ parentId, childId }),
      }),
  },
  attendance: {
    list: (params?: string) =>
      request(`/attendance${params ? `?${params}` : ''}`),
  },
  announcements: {
    list: () => request<unknown[]>('/announcements'),
    create: (data: Record<string, unknown>) =>
      request('/announcements', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  },
  grades: {
    list: () => request<unknown[]>('/grades'),
    create: (data: Record<string, unknown>) =>
      request('/grades', { method: 'POST', body: JSON.stringify(data) }),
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
  },
  assignments: {
    list: (params?: string) =>
      request<
        {
          id: string;
          type: string;
          title: string;
          subject: string;
          dueAt: string;
          description?: string;
          class?: { name: string };
        }[]
      >(`/assignments${params ? `?${params}` : ''}`),
    create: (data: Record<string, unknown>) =>
      request('/assignments', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: Record<string, unknown>) =>
      request(`/assignments/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
  },
  attachments: {
    list: (targetType: string, targetId: string) =>
      request<
        {
          id: string;
          filename: string;
          mimeType: string;
          size: number;
          createdAt: string;
        }[]
      >(`/attachments?targetType=${targetType}&targetId=${targetId}`),
    upload: async (
      file: File,
      fields: {
        targetType: string;
        targetId?: string;
        assignmentId?: string;
        studentId?: string;
      },
    ) => {
      const token = localStorage.getItem('accessToken');
      const form = new FormData();
      form.append('file', file);
      form.append('targetType', fields.targetType);
      if (fields.targetId) form.append('targetId', fields.targetId);
      if (fields.assignmentId) form.append('assignmentId', fields.assignmentId);
      if (fields.studentId) form.append('studentId', fields.studentId);
      const res = await fetch(`${API_BASE}/attachments`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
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
};
