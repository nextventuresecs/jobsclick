import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { cookies } from 'next/headers';
import { SESSION_COOKIE_NAME } from '../src/lib/auth-session';
import { POST } from '../src/app/api/auth/link-phone/verify/route';
import { JwtService } from '../../api/src/auth/jwt.service';

vi.mock('next/headers', () => ({ cookies: vi.fn() }));

describe('Phone-link session continuation', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('sets the exact API-issued token and keeps it out of the response body', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://127.0.0.1:3001');
    const jwt = new JwtService();
    const actor = 'local-student';
    const claims = { role: 'job_seeker', status: 'active' };
    const initial = await jwt.signAccessToken(actor, 7, { ...claims, requiresPhoneLink: true });
    const renewed = await jwt.signAccessToken(actor, 7, { ...claims, requiresPhoneLink: false });
    vi.mocked(cookies).mockImplementation(async () => ({
      get: () => ({ name: SESSION_COOKIE_NAME, value: initial }),
    }) as Awaited<ReturnType<typeof cookies>>);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({
      success: true,
      accessToken: renewed,
      user: { id: actor, requiresPhoneLink: false },
    })));

    const response = await POST(new NextRequest('http://localhost/api/auth/link-phone/verify', {
      method: 'POST',
      body: JSON.stringify({ phone: '6881784510', code: '123456' }),
    }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true, user: { id: actor, requiresPhoneLink: false } });
    const token = response.cookies.get(SESSION_COOKIE_NAME)?.value;
    expect(token).toBe(renewed);
    expect(await jwt.verifyAccessToken(token!)).toMatchObject({ sub: actor, tv: 7, requiresPhoneLink: false });
  });
});
