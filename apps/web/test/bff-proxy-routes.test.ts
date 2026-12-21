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

  it('downloads a private roster error report only through the authenticated batch route', async () => {
    const { GET } = await import('../src/app/api/bulk/batches/[id]/error-report/route.js');
    const id = 'b094eef6-96e3-4c04-9b9b-926a04e916d3';
    const token = await createValidToken('institution-a', 'intermediary');
    const path = `/bulk/batches/${id}/error-report`;
    const fetchReport = vi.fn().mockResolvedValue(new Response('row,phone,reason\n', {
      headers: { 'Content-Type': 'text/csv' },
    }));
    global.fetch = fetchReport;
    const unauthenticated = new NextRequest(`http://localhost:3000/api${path}`);
    expect((await GET(unauthenticated, { params: Promise.resolve({ id }) })).status).toBe(401);
    expect(fetchReport).not.toHaveBeenCalled();

    const request = new NextRequest(`http://localhost:3000/api${path}`, {
      headers: { cookie: `${SESSION_COOKIE_NAME}=${token}` },
    });
    const invalid = await GET(request, { params: Promise.resolve({ id: 'invalid' }) });
    expect(invalid.status).toBe(404);
    expect(fetchReport).not.toHaveBeenCalled();
    const response = await GET(request, { params: Promise.resolve({ id }) });
    expect(fetchReport).toHaveBeenCalledWith(`http://localhost:3001${path}`, expect.objectContaining({
      headers: expect.any(Headers),
    }));
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Disposition')).toContain('attachment');
    expect(response.headers.get('Cache-Control')).toContain('no-store');
    expect(await response.text()).toBe('row,phone,reason\n');
  });

  it('revokes all browser sessions before clearing the current cookie', async () => {
    const { DELETE } = await import('../src/app/api/auth/session/route.js');
    const token = await createValidToken();
    const makeRequest = (origin = 'http://localhost:3000') => new NextRequest(
      'http://localhost:3000/api/auth/session?all=true', {
        method: 'DELETE',
        headers: { origin, host: 'localhost:3000', cookie: `${SESSION_COOKIE_NAME}=${token}` },
      },
    );
    const send = vi.fn()
      .mockResolvedValueOnce(Response.json({ code: 'UNAVAILABLE' }, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ success: true }));
    global.fetch = send;

    const blocked = await DELETE(makeRequest('http://different.example'));
    expect(blocked.status).toBe(403);
    expect(send).not.toHaveBeenCalled();
    const failed = await DELETE(makeRequest());
    expect(failed.status).toBe(503);
    expect(failed.headers.has('set-cookie')).toBe(false);
    const success = await DELETE(makeRequest());
    expect(success.status).toBe(200);
    expect(success.headers.get('set-cookie')).toContain(`${SESSION_COOKIE_NAME}=`);
    const [target, request] = send.mock.calls[1]!;
    expect(target).toBe('http://localhost:3001/auth/sign-out-all');
    expect(request.method).toBe('POST');
    expect(request.headers.get('Authorization')).toBe(`Bearer ${token}`);
    expect(request.headers.has('Content-Type')).toBe(false);
    expect(request.body).toBeUndefined();
  });

  it('clears the current cookie when retry confirms revocation after a lost response', async () => {
    const { DELETE } = await import('../src/app/api/auth/session/route.js');
    const token = await createValidToken();
    const makeRequest = () => new NextRequest('http://localhost:3000/api/auth/session?all=true', {
      method: 'DELETE',
      headers: {
        origin: 'http://localhost:3000', host: 'localhost:3000',
        cookie: `${SESSION_COOKIE_NAME}=${token}`,
      },
    });
    global.fetch = vi.fn()
      .mockRejectedValueOnce(new Error('Upstream completed sign-out but its response was lost'))
      .mockResolvedValueOnce(Response.json({ code: 'SESSION_REVOKED' }, { status: 401 }))
      .mockResolvedValueOnce(Response.json({ code: 'UNAUTHORIZED' }, { status: 401 }));

    const lost = await DELETE(makeRequest());
    expect(lost.ok).toBe(false);
    expect(lost.headers.has('set-cookie')).toBe(false);
    const retry = await DELETE(makeRequest());
    expect(retry.status).toBe(200);
    expect(await retry.json()).toEqual({ authenticated: false });
    expect(retry.headers.get('set-cookie')).toContain('Max-Age=0');

    const unauthorized = await DELETE(makeRequest());
    expect(unauthorized.status).toBe(401);
    expect(unauthorized.headers.has('set-cookie')).toBe(false);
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

  it('forwards only the two supported vacancy maintenance methods for an internal job UUID', async () => {
    const { PUT, DELETE, PATCH } = await import('../src/app/api/bff/[...path]/route.js');
    const token = await createValidToken('employer-a', 'employer');
    const jobId = '11b975a8-3cc7-405f-b03e-f5785462125d';
    const send = vi.fn().mockImplementation(() => Response.json({ success: true }));
    global.fetch = send;
    for (const [method, handler, status] of [['PUT', PUT, 200], ['DELETE', DELETE, 200], ['PATCH', PATCH, 404]] as const) {
      const path = ['jobs', jobId];
      const req = new NextRequest(`http://localhost:3000/api/bff/${path.join('/')}`, { method,
        headers: { host: 'localhost:3000', origin: 'http://localhost:3000', cookie: `${SESSION_COOKIE_NAME}=${token}` },
        ...(method === 'PUT' ? { body: JSON.stringify({ title: 'Fixture job' }) } : {}),
      });
      expect((await handler(req, { params: Promise.resolve({ path }) })).status).toBe(status);
    }
    expect(send.mock.calls.map(([url, request]) => [url, request.method])).toEqual([
      [`http://localhost:3001/jobs/${jobId}`, 'PUT'], [`http://localhost:3001/jobs/${jobId}`, 'DELETE'],
    ]);
    const [, edit] = send.mock.calls[0]!;
    expect(edit.headers.get('Content-Type')).toBe('application/json');
    expect(edit.body).toBe(JSON.stringify({ title: 'Fixture job' }));
    const [, close] = send.mock.calls[1]!;
    expect(close.headers.get('Authorization')).toBe(`Bearer ${token}`);
    expect(close.headers.has('Content-Type')).toBe(false);
    expect(close.body).toBeUndefined();
  });
});
