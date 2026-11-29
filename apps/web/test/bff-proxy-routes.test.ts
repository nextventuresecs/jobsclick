import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { signSessionToken, SESSION_COOKIE_NAME } from '../src/lib/auth-session';

describe('Issue #179: Allowlisted BFF Proxy (/api/bff/[...path])', () => {
  const originalFetch = global.fetch;
  const testSecret = 'jobsclick-jwt-test-secret-at-least-32-chars-length';

  beforeEach(() => {
    process.env.JWT_SECRET = testSecret;
    process.env.INTERNAL_API_URL = 'http://localhost:3001';
  });

  afterEach(() => {
    vi.restoreAllMocks();
    global.fetch = originalFetch;
  });

  function createValidToken(userId = 'usr_test_123', role = 'job_seeker') {
    return signSessionToken({
      sub: userId,
      role,
      status: 'active',
      jti: 'jti_test_123',
    });
  }

  it('rejects unauthenticated requests with 401', async () => {
    const { GET } = await import('../src/app/api/bff/[...path]/route.js');
    const req = new NextRequest('http://localhost:3000/api/bff/profiles/seeker/me', {
      method: 'GET',
      headers: { host: 'localhost:3000' },
    });

    const res = await GET(req, { params: Promise.resolve({ path: ['profiles', 'seeker', 'me'] }) });
    expect(res.status).toBe(401);
  });

  it('rejects path traversal and non-allowlisted upstream paths', async () => {
    const { GET, POST } = await import('../src/app/api/bff/[...path]/route.js');
    const token = await createValidToken();

    const traversalReq = new NextRequest('http://localhost:3000/api/bff/profiles/../admin/secret', {
      method: 'GET',
      headers: {
        host: 'localhost:3000',
        cookie: `${SESSION_COOKIE_NAME}=${token}`,
      },
    });
    const traversalRes = await GET(traversalReq, {
      params: Promise.resolve({ path: ['profiles', '..', 'admin', 'secret'] }),
    });
    expect(traversalRes.status).toBe(404);

    const unknownReq = new NextRequest('http://localhost:3000/api/bff/internal/debug', {
      method: 'POST',
      headers: {
        host: 'localhost:3000',
        origin: 'http://localhost:3000',
        'sec-fetch-site': 'same-origin',
        cookie: `${SESSION_COOKIE_NAME}=${token}`,
      },
    });
    const unknownRes = await POST(unknownReq, {
      params: Promise.resolve({ path: ['internal', 'debug'] }),
    });
    expect(unknownRes.status).toBe(404);
  });

  it('forwards allowlisted seeker, apply, institution, employer, and admin routes with Bearer token from cookie', async () => {
    const { GET, POST, PUT } = await import('../src/app/api/bff/[...path]/route.js');
    const token = await createValidToken('usr_seeker_1', 'job_seeker');

    const captured: Array<{ url: string; auth: string | null; method: string }> = [];
    global.fetch = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      captured.push({
        url,
        auth: headers.get('Authorization'),
        method: init?.method || 'GET',
      });
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });

    const applyReq = new NextRequest('http://localhost:3000/api/bff/jobs/job-123/apply', {
      method: 'POST',
      headers: {
        host: 'localhost:3000',
        origin: 'http://localhost:3000',
        'sec-fetch-site': 'same-origin',
        cookie: `${SESSION_COOKIE_NAME}=${token}`,
      },
      body: JSON.stringify({}),
    });
    const applyRes = await POST(applyReq, {
      params: Promise.resolve({ path: ['jobs', 'job-123', 'apply'] }),
    });
    expect(applyRes.status).toBe(200);

    const instPutReq = new NextRequest('http://localhost:3000/api/bff/profiles/institution/me', {
      method: 'PUT',
      headers: {
        host: 'localhost:3000',
        origin: 'http://localhost:3000',
        'sec-fetch-site': 'same-origin',
        cookie: `${SESSION_COOKIE_NAME}=${token}`,
      },
      body: JSON.stringify({ institutionName: 'Govt ITI Pune' }),
    });
    const instPutRes = await PUT(instPutReq, {
      params: Promise.resolve({ path: ['profiles', 'institution', 'me'] }),
    });
    expect(instPutRes.status).toBe(200);

    const empJobsReq = new NextRequest('http://localhost:3000/api/bff/jobs/employer/me', {
      method: 'GET',
      headers: {
        host: 'localhost:3000',
        cookie: `${SESSION_COOKIE_NAME}=${token}`,
      },
    });
    const empJobsRes = await GET(empJobsReq, {
      params: Promise.resolve({ path: ['jobs', 'employer', 'me'] }),
    });
    expect(empJobsRes.status).toBe(200);

    expect(captured).toEqual([
      {
        url: 'http://localhost:3001/jobs/job-123/apply',
        auth: `Bearer ${token}`,
        method: 'POST',
      },
      {
        url: 'http://localhost:3001/profiles/institution/me',
        auth: `Bearer ${token}`,
        method: 'PUT',
      },
      {
        url: 'http://localhost:3001/jobs/employer/me',
        auth: `Bearer ${token}`,
        method: 'GET',
      },
    ]);
  });
});
