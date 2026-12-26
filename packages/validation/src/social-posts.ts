import { z } from 'zod';
import { optionalHttpUrlSchema } from './safe-url';

export const FREE_SOCIAL_POST_LIMIT = 2;
export const MAX_SOCIAL_POSTS = 6;

export const socialPlatformSchema = z.enum([
  'youtube',
  'instagram',
  'linkedin',
  'x',
  'facebook',
  'behance',
  'github',
]);
export type SocialPlatform = z.infer<typeof socialPlatformSchema>;

export interface ParsedSocialPost {
  readonly platform: SocialPlatform;
  readonly normalizedUrl: string;
  readonly embedUrl?: string;
}

const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

const PLATFORM_HOSTS: ReadonlyArray<{
  platform: SocialPlatform;
  hosts: readonly string[];
}> = [
  { platform: 'youtube', hosts: ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'] },
  { platform: 'instagram', hosts: ['instagram.com', 'www.instagram.com'] },
  { platform: 'linkedin', hosts: ['linkedin.com', 'www.linkedin.com', 'in.linkedin.com'] },
  { platform: 'x', hosts: ['x.com', 'www.x.com', 'twitter.com', 'www.twitter.com'] },
  { platform: 'facebook', hosts: ['facebook.com', 'www.facebook.com', 'm.facebook.com', 'fb.watch'] },
  { platform: 'behance', hosts: ['behance.net', 'www.behance.net'] },
  { platform: 'github', hosts: ['github.com', 'www.github.com'] },
];

function extractYoutubeVideoId(parsed: URL): string | null {
  const host = parsed.hostname.toLowerCase();
  let candidate: string | null = null;
  if (host === 'youtu.be') {
    candidate = parsed.pathname.split('/').filter(Boolean)[0] ?? null;
  } else if (parsed.pathname === '/watch') {
    candidate = parsed.searchParams.get('v');
  } else if (parsed.pathname.startsWith('/shorts/')) {
    candidate = parsed.pathname.split('/')[2] ?? null;
  } else if (parsed.pathname.startsWith('/embed/')) {
    candidate = parsed.pathname.split('/')[2] ?? null;
  }
  return candidate && YOUTUBE_ID_REGEX.test(candidate) ? candidate : null;
}

/**
 * Allow-listed HTTPS URL parser for social posts.
 * Strictly rejects raw HTML/iframes, non-HTTPS URLs, unknown domains, and wa.me/tel:/mailto:.
 */
export function parseSocialPostUrl(rawUrl: string): ParsedSocialPost | null {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.includes('<') || trimmed.includes('>')) {
    return null;
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') {
    return null;
  }
  const host = parsed.hostname.toLowerCase();
  const matched = PLATFORM_HOSTS.find((entry) => entry.hosts.includes(host));
  if (!matched) {
    return null;
  }

  if (matched.platform === 'youtube') {
    const videoId = extractYoutubeVideoId(parsed);
    return {
      platform: 'youtube',
      normalizedUrl: parsed.toString(),
      embedUrl: videoId ? `https://www.youtube-nocookie.com/embed/${videoId}` : undefined,
    };
  }

  // Non-YouTube platforms render as clean, cookie-free link cards (no third-party scripts).
  return {
    platform: matched.platform,
    normalizedUrl: parsed.toString(),
  };
}

export const socialPostSchema = z.object({
  id: z.string().min(1).max(64),
  platform: socialPlatformSchema,
  url: z
    .string()
    .refine((val) => parseSocialPostUrl(val) !== null, 'URL must be an allow-listed HTTPS link'),
  title: z.string().trim().max(160).optional(),
  sortOrder: z.number().int().min(0).default(0),
});
export type SocialPostItem = z.infer<typeof socialPostSchema>;

export const socialLinksSchema = z.object({
  instagram: optionalHttpUrlSchema,
  youtube: optionalHttpUrlSchema,
  linkedin: optionalHttpUrlSchema,
  github: optionalHttpUrlSchema,
  x: optionalHttpUrlSchema,
  facebook: optionalHttpUrlSchema,
  behance: optionalHttpUrlSchema,
  portfolio: optionalHttpUrlSchema,
});
export type SeekerSocialLinks = z.infer<typeof socialLinksSchema>;
