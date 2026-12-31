import { NextRequest, NextResponse } from 'next/server';
import { extractSessionToken, validateCsrf } from '@/lib/bff';
import { verifyToken } from '@/lib/auth-session';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const csrf = validateCsrf(req);
  if (!csrf.valid) {
    return NextResponse.json({ code: 'CSRF_VALIDATION_FAILED' }, { status: 403 });
  }
  const token = extractSessionToken(req);
  if (!token || !verifyToken(token)) {
    return NextResponse.json({ code: 'UNAUTHORIZED' }, { status: 401 });
  }

  const upstreamBase = (
    process.env.INTERNAL_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://localhost:3001'
  ).replace(/\/$/, '');

  const targetUrl = new URL(`${upstreamBase}/profiles/seeker/me/pdf/file`);
  req.nextUrl.searchParams.forEach((value, key) => {
    targetUrl.searchParams.set(key, value);
  });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const upstream = await fetch(targetUrl.toString(), {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: controller.signal,
    });

    if (upstream.status === 202) {
      return NextResponse.json(
        { status: 'pending' },
        { status: 202, headers: { 'Retry-After': '2', 'Cache-Control': 'no-store' } },
      );
    }

    if (!upstream.ok) {
      const payload = (await upstream.json().catch(() => ({}))) as { code?: string };
      return NextResponse.json(
        { code: payload.code || 'RESUME_UNAVAILABLE' },
        { status: upstream.status, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const bytes = await upstream.arrayBuffer();
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'inline; filename="JobsClick-resume.pdf"',
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return NextResponse.json({ code: 'RESUME_UNAVAILABLE' }, { status: 502 });
  } finally {
    clearTimeout(timeout);
  }
}
