import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type ApiModule = typeof import('./api');

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function pathOf(input: RequestInfo | URL): string {
  const raw = typeof input === 'string' ? input : input.toString();
  return new URL(raw, 'http://localhost').pathname;
}

describe('admin api refresh-on-401', () => {
  let api: ApiModule['api'];
  let setAccessToken: ApiModule['setAccessToken'];
  let getAccessToken: ApiModule['getAccessToken'];
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    localStorage.clear();
    vi.resetModules();
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    ({ api, setAccessToken, getAccessToken } = await import('./api'));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('on 401 refreshes via cookie, retries with new access token', async () => {
    setAccessToken('access-old');

    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = pathOf(input);
      if (path.endsWith('/auth/refresh')) {
        expect(init?.method).toBe('POST');
        expect(init?.credentials).toBe('include');
        expect(JSON.parse(String(init?.body))).toEqual({});
        return json(200, {
          accessToken: 'access-new',
          refreshToken: 'refresh-new',
          user: { id: 'u1', role: 'ADMIN' },
        });
      }
      if (path.endsWith('/auth/me')) {
        const auth = new Headers(init?.headers).get('Authorization');
        if (auth === 'Bearer access-old') {
          return json(401, { message: 'Unauthorized' });
        }
        expect(auth).toBe('Bearer access-new');
        return json(200, {
          id: 'u1',
          email: 'admin@school.test',
          firstName: 'Ada',
          lastName: 'Min',
          role: 'ADMIN',
          schoolId: 's1',
        });
      }
      throw new Error(`unexpected fetch ${path}`);
    });

    const me = await api.me();
    expect(me.id).toBe('u1');
    expect(getAccessToken()).toBe('access-new');
    expect(localStorage.getItem('accessToken')).toBeNull();
    expect(localStorage.getItem('refreshToken')).toBeNull();

    const paths = fetchMock.mock.calls.map(([input]) => pathOf(input as RequestInfo));
    expect(paths.filter((p) => p.endsWith('/auth/me'))).toHaveLength(2);
    expect(paths.filter((p) => p.endsWith('/auth/refresh'))).toHaveLength(1);
  });

  it('clears session and emits auth-expired when refresh is rejected', async () => {
    setAccessToken('access-old');
    const onExpired = vi.fn();
    window.addEventListener('eschool:auth-expired', onExpired);

    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const path = pathOf(input);
      if (path.endsWith('/auth/refresh')) {
        return json(401, { message: 'Invalid refresh token' });
      }
      if (path.endsWith('/auth/me')) {
        return json(401, { message: 'Unauthorized' });
      }
      throw new Error(`unexpected fetch ${path}`);
    });

    await expect(api.me()).rejects.toThrow(/Unauthorized|Request failed/);
    expect(getAccessToken()).toBeNull();
    expect(onExpired).toHaveBeenCalledTimes(1);

    window.removeEventListener('eschool:auth-expired', onExpired);
  });

  it('single-flights concurrent 401s through one /auth/refresh', async () => {
    setAccessToken('access-old');

    let releaseRefresh!: () => void;
    const refreshGate = new Promise<void>((resolve) => {
      releaseRefresh = resolve;
    });
    let refreshHits = 0;
    let meHits = 0;

    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = pathOf(input);
      if (path.endsWith('/auth/refresh')) {
        refreshHits += 1;
        await refreshGate;
        return json(200, {
          accessToken: 'access-new',
          refreshToken: 'refresh-new',
          user: { id: 'u1', role: 'ADMIN' },
        });
      }
      if (path.endsWith('/auth/me')) {
        meHits += 1;
        const auth = new Headers(init?.headers).get('Authorization');
        if (auth === 'Bearer access-old') {
          return json(401, { message: 'Unauthorized' });
        }
        return json(200, {
          id: 'u1',
          email: 'admin@school.test',
          firstName: 'Ada',
          lastName: 'Min',
          role: 'ADMIN',
          schoolId: 's1',
        });
      }
      throw new Error(`unexpected fetch ${path}`);
    });

    const a = api.me();
    const b = api.me();
    await vi.waitFor(() => expect(refreshHits).toBe(1));
    expect(meHits).toBe(2);
    releaseRefresh();

    const [u1, u2] = await Promise.all([a, b]);
    expect(u1.id).toBe('u1');
    expect(u2.id).toBe('u1');
    expect(refreshHits).toBe(1);
    expect(meHits).toBe(4); // 2×401 + 2×retry
    expect(getAccessToken()).toBe('access-new');
  });

  it('does not call /auth/refresh when login itself returns 401', async () => {
    setAccessToken(null);
    let refreshHits = 0;

    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const path = pathOf(input);
      if (path.endsWith('/auth/refresh')) {
        refreshHits += 1;
        return json(200, {
          accessToken: 'x',
          refreshToken: 'y',
          user: { id: 'u1' },
        });
      }
      if (path.endsWith('/auth/login')) {
        return json(401, { message: 'Invalid email or password' });
      }
      throw new Error(`unexpected fetch ${path}`);
    });

    await expect(api.login('a@b.c', 'wrong-password')).rejects.toThrow(
      /Invalid email or password/,
    );
    expect(refreshHits).toBe(0);
    expect(getAccessToken()).toBeNull();
  });

  it('login stores access in memory only (not localStorage)', async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const path = pathOf(input);
      if (path.endsWith('/auth/login')) {
        return json(200, {
          accessToken: 'access-login',
          refreshToken: 'should-not-persist',
          user: {
            id: 'u1',
            email: 'admin@school.test',
            firstName: 'Ada',
            lastName: 'Min',
            role: 'ADMIN',
            schoolId: 's1',
          },
        });
      }
      throw new Error(`unexpected fetch ${path}`);
    });

    await api.login('admin@school.test', 'Password1');
    expect(getAccessToken()).toBe('access-login');
    expect(localStorage.getItem('accessToken')).toBeNull();
    expect(localStorage.getItem('refreshToken')).toBeNull();
  });
});
