import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import type { SupabaseClient } from '@supabase/supabase-js';

let cachedLogoDataUri: string | null = null;

function findLogoSvgPath(): string | null {
  const candidates = [
    path.resolve(process.cwd(), 'apps/web/public/jobsclick-logo.svg'),
    path.resolve(process.cwd(), '../web/public/jobsclick-logo.svg'),
    path.resolve(__dirname, '../../../web/public/jobsclick-logo.svg'),
    path.resolve(__dirname, '../../../../apps/web/public/jobsclick-logo.svg'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

/**
 * Loads the REAL JobsClick SVG logo file and rasterizes it once via sharp to a crisp PNG data URI
 * so @react-pdf/renderer displays exact brand gradients and typography.
 */
export async function getJobsClickLogoDataUri(): Promise<string | undefined> {
  if (cachedLogoDataUri) return cachedLogoDataUri;
  const svgPath = findLogoSvgPath();
  if (!svgPath) return undefined;
  try {
    // Expand viewBox width in-memory so librsvg's fallback font never clips the trailing "k"
    const rawSvg = fs.readFileSync(svgPath, 'utf-8');
    const safeSvg = rawSvg.replace(/viewBox="0 0 540 140"/, 'viewBox="0 0 600 140"');
    const pngBuffer = await sharp(Buffer.from(safeSvg, 'utf-8')).resize({ height: 96 }).png().toBuffer();
    cachedLogoDataUri = `data:image/png;base64,${pngBuffer.toString('base64')}`;
    return cachedLogoDataUri;
  } catch (err) {
    console.warn('[pdf-assets] Failed to rasterize jobsclick-logo.svg:', err);
    return undefined;
  }
}

function getAllowedStorageOrigins(): Set<string> {
  const origins = new Set<string>();
  for (const raw of [process.env['SUPABASE_URL'], process.env['SUPABASE_PUBLIC_URL']]) {
    if (!raw?.trim()) continue;
    try {
      origins.add(new URL(raw.trim()).origin);
    } catch {
      // ignore invalid URL
    }
  }
  if (process.env['NODE_ENV'] !== 'production') {
    origins.add('http://127.0.0.1:54321');
    origins.add('http://localhost:54321');
  }
  return origins;
}

function parseSupabaseObjectPath(
  url: URL,
): { bucket: 'private' | 'profile-media'; objectPath: string } | null {
  const match = /^\/storage\/v1\/object\/(?:public|authenticated|sign)\/(private|profile-media)\/(.+)$/.exec(
    url.pathname,
  );
  if (!match) return null;
  const bucket = match[1] as 'private' | 'profile-media';
  const objectPath = decodeURIComponent(match[2] || '').replace(/^\/+/, '');
  if (!objectPath || objectPath.includes('..')) return null;
  return { bucket, objectPath };
}

/**
 * Safely reads a seeker profile photo from Supabase Storage (private or profile-media)
 * and converts ANY supported format (including WebP) to a crisp JPEG data URI for @react-pdf/renderer.
 * Rejects disallowed hosts to prevent SSRF.
 */
export async function loadSeekerPhotoDataUri(
  rawUrl: string | undefined,
  supabase?: SupabaseClient | null,
): Promise<string | undefined> {
  if (!rawUrl?.trim()) return undefined;
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('data:image/jpeg;base64,') || trimmed.startsWith('data:image/png;base64,')) {
    return trimmed;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return undefined;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined;

  const allowedOrigins = getAllowedStorageOrigins();
  if (allowedOrigins.size > 0 && !allowedOrigins.has(parsed.origin)) {
    console.warn(`[pdf-assets] Rejected photo URL from disallowed origin: ${parsed.origin}`);
    return undefined;
  }

  let rawBuffer: Buffer | null = null;
  const storageRef = parseSupabaseObjectPath(parsed);

  if (supabase && storageRef) {
    const { data, error } = await supabase.storage
      .from(storageRef.bucket)
      .download(storageRef.objectPath);
    if (!error && data) {
      rawBuffer = Buffer.from(await data.arrayBuffer());
    }
  }

  if (!rawBuffer) {
    const res = await fetch(parsed.toString(), { cache: 'no-store' }).catch(() => null);
    if (!res || !res.ok) return undefined;
    rawBuffer = Buffer.from(await res.arrayBuffer());
  }

  if (!rawBuffer || rawBuffer.length === 0) return undefined;

  try {
    const jpegBuffer = await sharp(rawBuffer)
      .rotate()
      .resize(240, 240, { fit: 'cover' })
      .jpeg({ quality: 88 })
      .toBuffer();
    return `data:image/jpeg;base64,${jpegBuffer.toString('base64')}`;
  } catch (err) {
    console.warn('[pdf-assets] Failed to convert seeker photo to JPEG:', err);
    return undefined;
  }
}
