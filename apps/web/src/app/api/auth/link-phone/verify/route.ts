import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getSessionCookieConfig } from '@indian-job-portal/validation';
import { SESSION_COOKIE_NAME, verifyToken } from '@/lib/auth-session';

export async function POST(req: NextRequest) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return NextResponse.json({ error: 'Unauthorized: Session required' }, { status: 401 });
  }

  const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL;
  if (!apiBaseUrl) {
    return NextResponse.json({ error: 'Service configuration error: API URL missing' }, { status: 500 });
  }

  try {
    const body = await req.json();
    const res = await fetch(`${apiBaseUrl}/auth/link-phone/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(data, { status: res.status });
    }

    const { accessToken, ...result } = data;
    const currentSession = verifyToken(token);
    const renewed = typeof accessToken === 'string' ? verifyToken(accessToken) : null;
    if (!currentSession || !renewed || renewed.sub !== currentSession.sub || renewed.requiresPhoneLink) {
      return NextResponse.json({ code: 'PHONE_LINK_SESSION_UNAVAILABLE' }, { status: 502 });
    }
    const response = NextResponse.json(result, { status: res.status });
    response.cookies.set({ ...getSessionCookieConfig(), value: accessToken });
    return response;
  } catch {
    return NextResponse.json({ error: 'Failed to contact authentication service' }, { status: 500 });
  }
}
