import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockGetServerSession = vi.fn();
const mockNotFound = vi.fn(() => {
  throw new Error('NEXT_NOT_FOUND');
});

vi.mock('../src/lib/auth-session', () => ({
  getServerSession: () => mockGetServerSession(),
}));

vi.mock('next/navigation', () => ({
  notFound: () => mockNotFound(),
}));

describe('P2 edge & security hygiene (#11, #12, #13)', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  describe('#12 /api/sentry-test admin role check', () => {
    it('allows role "admin" and rejects legacy "platform_admin" and "job_seeker" in staging', async () => {
      process.env['APP_ENV'] = 'staging';
      delete process.env['SENTRY_TEST_SECRET'];
      delete process.env['ADMIN_DASHBOARD_SECRET'];

      const { GET } = await import('../src/app/api/sentry-test/route.js');

      mockGetServerSession.mockResolvedValueOnce({ role: 'admin', id: 'u-1' });
      const adminRes = await GET(new Request('http://127.0.0.1:3000/api/sentry-test'));
      expect(adminRes.status).toBe(200);

      mockGetServerSession.mockResolvedValueOnce({ role: 'platform_admin', id: 'u-2' });
      const legacyRes = await GET(new Request('http://127.0.0.1:3000/api/sentry-test'));
      expect(legacyRes.status).toBe(401);

      mockGetServerSession.mockResolvedValueOnce({ role: 'job_seeker', id: 'u-3' });
      const seekerRes = await GET(new Request('http://127.0.0.1:3000/api/sentry-test'));
      expect(seekerRes.status).toBe(401);
    });
  });

  describe('#13 middleware buildSafeRedirectUrl', () => {
    it('normalizes protocol-relative //evil.com and preserves loopback host only outside strict env', async () => {
      process.env['APP_ENV'] = 'test';
      const mod = await import('../src/middleware.js');
      const localReq = new NextRequest('http://localhost:3000/workspace', {
        headers: { host: '127.0.0.1:3000' },
      });
      expect(mod.buildSafeRedirectUrl(localReq, '/', '?authRequired=1').toString()).toBe(
        'http://127.0.0.1:3000/?authRequired=1',
      );
      expect(mod.buildSafeRedirectUrl(localReq, '//evil.com').toString()).toBe(
        'http://127.0.0.1:3000/evil.com',
      );
      expect(mod.buildSafeRedirectUrl(localReq, '/jobs', 'not-a-query').toString()).toBe(
        'http://127.0.0.1:3000/jobs',
      );
    });

    it('rejects untrusted x-forwarded-host in staging and prevents /en//evil.com open redirect', async () => {
      process.env['APP_ENV'] = 'staging';
      process.env['NEXT_PUBLIC_APP_URL'] = 'https://staging.jobsclick.live';
      const mod = await import('../src/middleware.js');

      const wsRes = mod.middleware(
        new NextRequest('https://staging.jobsclick.live/workspace', {
          headers: { 'x-forwarded-host': 'evil.example', 'x-forwarded-proto': 'https' },
        }),
      );
      expect(wsRes.status).toBe(307);
      expect(wsRes.headers.get('location')).toBe('https://staging.jobsclick.live/?authRequired=1');

      const enRes = mod.middleware(
        new NextRequest('https://staging.jobsclick.live/en//evil.com', {
          headers: { 'x-forwarded-host': 'attacker.example' },
        }),
      );
      expect(enRes.status).toBe(308);
      expect(enRes.headers.get('location')).toBe('https://staging.jobsclick.live/evil.com');
    });
  });

  describe('#11 /profile-design-preview server layout guard', () => {
    it('calls notFound() in staging/production', async () => {
      process.env['APP_ENV'] = 'staging';
      (process.env as Record<string, string>)['NODE_ENV'] = 'production';
      const mod = await import('../src/app/profile-design-preview/layout.jsx');
      const PreviewLayout = mod.default as unknown as (props: { children: unknown }) => unknown;
      expect(() => PreviewLayout({ children: null })).toThrow('NEXT_NOT_FOUND');
      expect(mockNotFound).toHaveBeenCalledTimes(1);
    });

    it('allows rendering in local development', async () => {
      process.env['APP_ENV'] = 'development';
      (process.env as Record<string, string>)['NODE_ENV'] = 'development';
      const mod = await import('../src/app/profile-design-preview/layout.jsx');
      const PreviewLayout = mod.default as unknown as (props: { children: unknown }) => unknown;
      expect(() => PreviewLayout({ children: 'ok' })).not.toThrow();
      expect(mockNotFound).not.toHaveBeenCalled();
    });
  });
});
