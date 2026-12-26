import { NextRequest, NextResponse } from 'next/server';
import { extractSessionToken, validateCsrf } from '@/lib/bff';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const csrf = validateCsrf(req);
  if (!csrf.valid) {
    return NextResponse.json({ error: csrf.error || 'FORBIDDEN' }, { status: 403 });
  }

  const token = extractSessionToken(req);
  if (!token) {
    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  }

  const kind = req.nextUrl.searchParams.get('kind') || 'photo';
  if (kind !== 'photo' && kind !== 'cover' && kind !== 'logo') {
    return NextResponse.json({ error: 'INVALID_MEDIA_KIND' }, { status: 400 });
  }

  const apiBase =
    process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
  const incomingForm = await req.formData().catch(() => null);
  const file = incomingForm?.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'MEDIA_FILE_REQUIRED' }, { status: 400 });
  }

  const forwardForm = new FormData();
  forwardForm.append('file', file, file.name);

  try {
    const upstream = await fetch(
      `${apiBase}/profiles/seeker/me/media?kind=${encodeURIComponent(kind)}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: forwardForm,
      },
    );
    const body = await upstream.text();
    return new NextResponse(body, {
      status: upstream.status,
      headers: {
        'Content-Type': upstream.headers.get('content-type') || 'application/json',
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return NextResponse.json({ error: 'MEDIA_STORAGE_UNAVAILABLE' }, { status: 503 });
  }
}
