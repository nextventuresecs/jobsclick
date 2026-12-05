import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { isStrictEnv, getSessionCookieConfig } from '@indian-job-portal/validation';
import { SESSION_COOKIE_NAME, verifyToken } from '@/lib/auth-session';
import { forwardBffRequest } from '@/lib/bff';

function isValidOrigin(req: NextRequest): boolean {
  const origin = req.headers.get('origin');
  const host = req.headers.get('host');
  if (!origin || !host) return false;
  try {
    const originUrl = new URL(origin);
    return originUrl.host === host;
  } catch {
    return false;
  }
}

/**
 * GET /api/auth/session
 * Returns ONLY sanitized user identity metadata. NEVER exposes the raw JWT accessToken to client JS.
 */
export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = verifyToken(token);

  if (!session) {
    return NextResponse.json({ authenticated: false, user: null }, { status: 200 });
  }

  return NextResponse.json(
    {
      authenticated: true,
      user: {
        id: session.sub,
        role: session.role,
        status: session.status,
        requiresPhoneLink: session.requiresPhoneLink ?? false,
      },
    },
    {
      status: 200,
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    }
  );
}

/**
 * POST /api/auth/session
 * Verifies a server-signed JWT and stores it in a strict __Host- HttpOnly cookie.
 */
export async function POST(req: NextRequest) {
  if (isStrictEnv() && !isValidOrigin(req)) {
    return NextResponse.json({ error: 'Invalid origin' }, { status: 403 });
  }

  try {
    const body = await req.json();
    const token = typeof body?.token === 'string' ? body.token : null;
    const verified = verifyToken(token);

    if (!verified || !token) {
      return NextResponse.json({ error: 'Invalid or expired session token' }, { status: 401 });
    }

    const ttlSeconds = Math.max(0, verified.exp - Math.floor(Date.now() / 1000));
    const response = NextResponse.json({
      authenticated: true,
      user: {
        id: verified.sub,
        role: verified.role,
        status: verified.status,
        requiresPhoneLink: verified.requiresPhoneLink ?? false,
      },
    });

    response.cookies.set({
      ...getSessionCookieConfig(),
      value: token,
      maxAge: ttlSeconds,
    });

    return response;
  } catch {
    // Never echo raw err.message to client
    return NextResponse.json({ error: 'Bad request' }, { status: 400 });
  }
}

/**
 * DELETE /api/auth/session
 * Clears the HttpOnly session cookie.
 */
export async function DELETE(req: NextRequest) {
  if (isStrictEnv() && !isValidOrigin(req)) {
    return NextResponse.json({ error: 'Invalid origin' }, { status: 403 });
  }

  if (req.nextUrl.searchParams.get('all') === 'true') {
    if (!isValidOrigin(req)) {
      return NextResponse.json({ code: 'CSRF_VALIDATION_FAILED' }, { status: 403 });
    }
    const upstreamRequest = new NextRequest(new URL(req.nextUrl.pathname, req.nextUrl.origin), {
      method: 'POST',
      headers: req.headers,
    });
    const revoked = await forwardBffRequest(upstreamRequest, '/auth/sign-out-all');
    if (!revoked.ok) {
      if (revoked.status !== 401) return revoked;
      const details = await revoked.clone().json().catch(() => null);
      if (details?.code !== 'SESSION_REVOKED') return revoked;
    }
  }

  const response = NextResponse.json({ authenticated: false });
  response.cookies.set({ ...getSessionCookieConfig(), value: '', maxAge: 0 });
  return response;
}
