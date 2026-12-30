import { NextRequest, NextResponse } from 'next/server';
import {
  portfolioItemSchema,
  type PortfolioItem,
} from '@indian-job-portal/validation';
import { extractSessionToken } from '@/lib/bff';

export const dynamic = 'force-dynamic';

type ProjectWithSignedMedia = PortfolioItem & {
  signedCoverUrl?: string;
  signedMediaUrls?: string[];
};

const SAFE_HANDLE_OR_SLUG_RE = /^[a-z0-9][a-z0-9-]{0,119}$/i;
const SAFE_ASSET_RE = /^(cover|[0-4])$/;

function isAllowedStorageOrigin(rawUrl: string): boolean {
  try {
    const target = new URL(rawUrl);
    if (target.protocol !== 'https:' && target.protocol !== 'http:') return false;
    const allowedBases = [
      process.env['SUPABASE_URL'],
      process.env['SUPABASE_PUBLIC_URL'],
      process.env['NEXT_PUBLIC_SUPABASE_URL'],
    ].filter((v): v is string => Boolean(v && v.trim()));
    if (allowedBases.length === 0) {
      return target.hostname === '127.0.0.1' || target.hostname === 'localhost';
    }
    return allowedBases.some((base) => {
      try {
        return new URL(base).origin === target.origin;
      } catch {
        return false;
      }
    });
  } catch {
    return false;
  }
}

export async function GET(
  req: NextRequest,
  context: {
    params: Promise<{ handle: string; slug: string; asset: string }>;
  },
) {
  const { handle, slug, asset } = await context.params;
  const noStoreHeaders = {
    'Cache-Control': 'private, no-store, max-age=0',
    Vary: 'Cookie',
  };

  if (
    !SAFE_HANDLE_OR_SLUG_RE.test(handle) ||
    !SAFE_HANDLE_OR_SLUG_RE.test(slug) ||
    !SAFE_ASSET_RE.test(asset)
  ) {
    return new NextResponse('Not Found', { status: 404, headers: noStoreHeaders });
  }

  const apiBase =
    process.env['API_URL'] || process.env['NEXT_PUBLIC_API_URL'] || 'http://localhost:3001';
  const token = extractSessionToken(req);

  const upstreamRes = await fetch(
    `${apiBase}/profiles/public/p/${encodeURIComponent(handle)}/projects/${encodeURIComponent(slug)}`,
    {
      cache: 'no-store',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    },
  ).catch(() => null);

  if (!upstreamRes || !upstreamRes.ok) {
    return new NextResponse('Not Found', { status: 404, headers: noStoreHeaders });
  }

  const raw = (await upstreamRes.json().catch(() => null)) as ProjectWithSignedMedia | null;
  if (!raw) {
    return new NextResponse('Not Found', { status: 404, headers: noStoreHeaders });
  }

  const parsed = portfolioItemSchema.safeParse(raw);
  if (!parsed.success) {
    return new NextResponse('Not Found', { status: 404, headers: noStoreHeaders });
  }

  const targetUrl =
    asset === 'cover'
      ? raw.signedCoverUrl
      : Array.isArray(raw.signedMediaUrls)
        ? raw.signedMediaUrls[Number(asset)]
        : undefined;

  if (!targetUrl || !isAllowedStorageOrigin(targetUrl)) {
    return new NextResponse('Not Found', { status: 404, headers: noStoreHeaders });
  }

  const fileRes = await fetch(targetUrl, { cache: 'no-store' }).catch(() => null);
  if (!fileRes || !fileRes.ok) {
    return new NextResponse('Not Found', { status: 404, headers: noStoreHeaders });
  }

  const contentType = fileRes.headers.get('content-type') || 'application/octet-stream';
  if (!contentType.startsWith('image/')) {
    return new NextResponse('Not Found', { status: 404, headers: noStoreHeaders });
  }

  const isPublic = parsed.data.visibility === 'public';
  const bytes = await fileRes.arrayBuffer();

  return new NextResponse(bytes, {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'X-Content-Type-Options': 'nosniff',
      ...(isPublic
        ? { 'Cache-Control': 'public, max-age=3600' }
        : {
            'Cache-Control': 'private, no-store, max-age=0',
            Vary: 'Cookie',
          }),
    },
  });
}
