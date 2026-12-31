import QRCode from 'qrcode';
import { scrubPublicText } from '@indian-job-portal/validation';

export type ShareCardStyle = 'minimal' | 'warm' | 'dark';
export type ShareCardSize = 'landscape' | 'portrait';

export interface ShareCardProject {
  readonly title: string;
  readonly summary?: string | null;
  readonly visibility: 'public' | 'employers_only' | 'only_me';
  readonly isFeatured?: boolean;
  readonly deletedAt?: string | null;
}

export interface ShareCardData {
  readonly fullName: string;
  readonly headline?: string | null;
  readonly role?: string | null;
  readonly city?: string | null;
  readonly state?: string | null;
  /** Optional fallback pre-formatted location string. */
  readonly location?: string | null;
  /** Optional pre-formatted total experience label (e.g. "1 yr 1 mo exp"). */
  readonly totalExperience?: string | null;
  readonly topSkills: readonly string[];
  readonly photoUrl?: string | null;
  readonly publicUrl: string;
  readonly openToWork?: boolean;
  readonly projectsSectionEnabled?: boolean;
  readonly featuredProject?: ShareCardProject | null;
}

export interface ShareCardLabels {
  readonly scanToViewPortfolio: string;
  readonly featuredProjectLabel: string;
  readonly openToWorkLabel: string;
}

export interface ShareCardPalette {
  readonly bg: string;
  readonly surface: string;
  readonly border: string;
  readonly divider: string;
  readonly text: string;
  readonly muted: string;
  readonly accent: string;
  readonly accentStart: string;
  readonly accentEnd: string;
  readonly logoJobs: string;
  readonly logoClick: string;
  readonly chipBg: string;
  readonly chipBorder: string;
  readonly chipText: string;
  readonly avatarBg: string;
  readonly avatarText: string;
  readonly statusBg: string;
  readonly statusBorder: string;
  readonly statusText: string;
  readonly statusDot: string;
  readonly projectBg: string;
  readonly projectBorder: string;
  readonly qrPlateBorder: string;
}

export interface ResolvedShareCardContent {
  readonly fullName: string;
  readonly initials: string;
  readonly headline: string;
  readonly location: string;
  readonly totalExperience: string;
  readonly topSkills: readonly string[];
  readonly photoUrl: string | undefined;
  readonly openToWork: boolean;
  readonly featuredProject: { readonly title: string; readonly summary: string } | null;
  readonly publicUrl: string;
  readonly displayUrl: string;
}

export const DEFAULT_SHARE_CARD_LABELS: ShareCardLabels = {
  scanToViewPortfolio: 'Scan to view portfolio',
  featuredProjectLabel: 'Featured project',
  openToWorkLabel: 'Open to work',
};

export const SHARE_CARD_DIMENSIONS: Record<ShareCardSize, { width: number; height: number }> = {
  landscape: { width: 1200, height: 630 },
  portrait: { width: 1080, height: 1350 },
};

const FONT_STACK = '"Inter Variable", "Noto Sans Devanagari Variable", Inter, sans-serif';

const STYLE_PALETTES: Record<ShareCardStyle, ShareCardPalette> = {
  minimal: {
    bg: '#F4F4F5',
    surface: '#FFFFFF',
    border: '#E4E4E7',
    divider: '#E4E4E7',
    text: '#09090B',
    muted: '#52525B',
    accent: '#C2410C',
    accentStart: '#EA580C',
    accentEnd: '#C2410C',
    logoJobs: '#18181B',
    logoClick: '#EA580C',
    chipBg: '#F4F4F5',
    chipBorder: '#E4E4E7',
    chipText: '#18181B',
    avatarBg: '#F4F4F5',
    avatarText: '#18181B',
    statusBg: '#ECFDF5',
    statusBorder: '#A7F3D0',
    statusText: '#065F46',
    statusDot: '#10B981',
    projectBg: '#FAFAFA',
    projectBorder: '#E4E4E7',
    qrPlateBorder: '#E4E4E7',
  },
  warm: {
    bg: '#FFF3E8',
    surface: '#FFFFFF',
    border: '#FED7AA',
    divider: '#FFEDD5',
    text: '#0F172A',
    muted: '#57534E',
    accent: '#C2410C',
    accentStart: '#FB923C',
    accentEnd: '#C2410C',
    logoJobs: '#0F172A',
    logoClick: '#EA580C',
    chipBg: '#FFF4EB',
    chipBorder: '#FED7AA',
    chipText: '#9A3412',
    avatarBg: '#FFF0E5',
    avatarText: '#C2410C',
    statusBg: '#ECFDF5',
    statusBorder: '#A7F3D0',
    statusText: '#065F46',
    statusDot: '#10B981',
    projectBg: '#FFF8F2',
    projectBorder: '#FED7AA',
    qrPlateBorder: '#FED7AA',
  },
  dark: {
    bg: '#0C0C0F',
    surface: '#18181B',
    border: '#2E2E35',
    divider: '#2E2E35',
    text: '#FAFAFA',
    muted: '#A1A1AA',
    accent: '#FB923C',
    accentStart: '#F97316',
    accentEnd: '#FBBF24',
    logoJobs: '#FAFAFA',
    logoClick: '#FB923C',
    chipBg: '#27272A',
    chipBorder: '#3F3F46',
    chipText: '#F4F4F5',
    avatarBg: '#27272A',
    avatarText: '#FB923C',
    statusBg: '#052E24',
    statusBorder: '#065F46',
    statusText: '#6EE7B7',
    statusDot: '#34D399',
    projectBg: '#202026',
    projectBorder: '#3F3F46',
    qrPlateBorder: '#FFFFFF',
  },
};

const JOBSCLICK_ICON_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" fill="none">' +
  '<defs>' +
  '<linearGradient id="jRibbonGrad" x1="40" y1="30" x2="110" y2="160" gradientUnits="userSpaceOnUse">' +
  '<stop offset="0%" stop-color="#FB923C"/>' +
  '<stop offset="45%" stop-color="#F97316"/>' +
  '<stop offset="100%" stop-color="#EA580C"/>' +
  '</linearGradient>' +
  '<linearGradient id="jFoldGrad" x1="60" y1="70" x2="110" y2="140" gradientUnits="userSpaceOnUse">' +
  '<stop offset="0%" stop-color="#F97316"/>' +
  '<stop offset="100%" stop-color="#C2410C"/>' +
  '</linearGradient>' +
  '</defs>' +
  '<path d="M110 50 L110 115 C110 142 88 162 58 162 C34 162 20 148 20 134 C20 124 28 116 38 116 C46 116 52 122 58 122 C68 122 76 114 76 102 L76 75 L110 50 Z" fill="url(#jRibbonGrad)"/>' +
  '<path d="M76 75 L110 50 L110 115 C110 128 103 140 92 148 C103 140 110 127 110 115 L110 50 Z" fill="url(#jFoldGrad)" opacity="0.45"/>' +
  '<path d="M110 50 C110 43 104 38 97 41 L78 52 C73 55 70 61 70 67 L70 102 C70 119 58 128 46 128 C36 128 30 122 30 134 C30 142 42 152 58 152 C82 152 100 135 100 112 L100 50 Z" fill="url(#jRibbonGrad)"/>' +
  '<path d="M124 44 C124 37 132 32 138 36 L175 60 C181 64 181 74 175 78 L138 102 C132 106 124 101 124 94 Z" fill="#FBBF24"/>' +
  '</svg>';

const JOBSCLICK_ICON_DATA_URI = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(JOBSCLICK_ICON_SVG)}`;

export function getSharePalette(style: ShareCardStyle): ShareCardPalette {
  return STYLE_PALETTES[style];
}

export function formatDisplayUrl(publicUrl: string): string {
  const trimmed = publicUrl.trim();
  if (!trimmed) return '';
  const withoutProtocol = trimmed.replace(/^https?:\/\//i, '');
  return withoutProtocol.replace(/\/+$/, '');
}

export function resolveConfiguredPublicUrl(
  handle?: string | null,
  configuredSiteUrl?: string | null,
): string | undefined {
  const normalizedHandle = (handle ?? '').trim().toLowerCase();
  if (!normalizedHandle) return undefined;
  const rawBase =
    (configuredSiteUrl ?? '').trim() ||
    (typeof process !== 'undefined' ? (process.env['NEXT_PUBLIC_APP_URL'] ?? '').trim() : '') ||
    (typeof window !== 'undefined' ? window.location.origin : '') ||
    'https://jobsclick.in';
  const base = rawBase.replace(/\/+$/, '');
  return `${base}/p/${encodeURIComponent(normalizedHandle)}`;
}

export function getInitials(fullName: string): string {
  const parts = fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'J';
  if (parts.length === 1) {
    const chars = Array.from(parts[0] ?? '');
    return (chars[0] ?? 'J').toUpperCase();
  }
  const first = Array.from(parts[0] ?? '')[0] ?? '';
  const last = Array.from(parts[parts.length - 1] ?? '')[0] ?? '';
  return `${first}${last}`.toUpperCase() || 'J';
}

export function scrubShareText(value?: string | null): string {
  if (!value) return '';
  return scrubPublicText(value).replace(/\s+/g, ' ').trim();
}

export function resolveShareCardContent(data: ShareCardData): ResolvedShareCardContent {
  const fullName = scrubShareText(data.fullName) || 'JobsClick Member';
  const headline = scrubShareText(data.headline) || scrubShareText(data.role);

  const city = scrubShareText(data.city);
  const state = scrubShareText(data.state);
  let location = '';
  if (city || state) {
    const parts: string[] = [];
    if (city) parts.push(city);
    if (state && state.toLowerCase() !== city.toLowerCase()) parts.push(state);
    location = parts.join(', ');
  } else {
    location = scrubShareText(data.location);
  }

  const seenSkills = new Set<string>();
  const topSkills: string[] = [];
  for (const rawSkill of data.topSkills) {
    const cleaned = scrubShareText(rawSkill);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seenSkills.has(key)) continue;
    seenSkills.add(key);
    topSkills.push(cleaned);
    if (topSkills.length === 3) break;
  }

  let featuredProject: ResolvedShareCardContent['featuredProject'] = null;
  if (
    data.projectsSectionEnabled !== false &&
    data.featuredProject &&
    data.featuredProject.visibility === 'public' &&
    !data.featuredProject.deletedAt
  ) {
    const title = scrubShareText(data.featuredProject.title);
    const summary = scrubShareText(data.featuredProject.summary);
    if (title) {
      featuredProject = { title, summary };
    }
  }

  const rawPhoto = (data.photoUrl ?? '').trim();
  const photoUrl = rawPhoto && /^https?:\/\//i.test(rawPhoto) ? rawPhoto : rawPhoto.startsWith('data:image/') || rawPhoto.startsWith('/') ? rawPhoto : undefined;

  const publicUrl = data.publicUrl.trim();
  const totalExperience = scrubShareText(data.totalExperience);

  return {
    fullName,
    initials: getInitials(fullName),
    headline,
    location,
    totalExperience,
    topSkills,
    photoUrl,
    openToWork: Boolean(data.openToWork),
    featuredProject,
    publicUrl,
    displayUrl: formatDisplayUrl(publicUrl),
  };
}

export function getShareChannelUrls(publicUrl: string, name: string): {
  whatsapp: string;
  linkedin: string;
  x: string;
  facebook: string;
  telegram: string;
  email: string;
} {
  const safeName = scrubShareText(name);
  const text = `${safeName} — JobsClick Profile`;
  const encUrl = encodeURIComponent(publicUrl);
  const encText = encodeURIComponent(`${text}\n${publicUrl}`);

  return {
    whatsapp: `https://wa.me/?text=${encText}`,
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encUrl}`,
    x: `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encUrl}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encUrl}`,
    telegram: `https://t.me/share/url?url=${encUrl}&text=${encodeURIComponent(text)}`,
    email: `mailto:?subject=${encodeURIComponent(text)}&body=${encText}`,
  };
}

export async function generateQrDataUrl(url: string, size = 320): Promise<string> {
  return QRCode.toDataURL(url, {
    width: size,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: '#09090B', light: '#FFFFFF' },
  });
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Splits text into word/separator tokens so we never slice mid-word.
 */
function tokenizeWords(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  return trimmed.split(/\s+/).filter(Boolean);
}

const TRAILING_SEPARATOR_RE = /[\s|,;:/•·—–-]+$/;

function cleanTrailingSeparator(line: string): string {
  return line.replace(TRAILING_SEPARATOR_RE, '').trim();
}

export type MeasureWidthFn = (text: string) => number;

/**
 * Wraps text into at most maxLines lines without ever appending "...".
 * Reports `fits: false` when words do not fit in maxLines.
 */
export function wrapWords(
  text: string,
  maxWidth: number,
  maxLines: number,
  measureWidth: MeasureWidthFn,
): { lines: string[]; fits: boolean } {
  const words = tokenizeWords(text);
  if (words.length === 0) return { lines: [], fits: true };

  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i] ?? '';
    const candidate = current ? `${current} ${word}` : word;
    if (measureWidth(candidate) <= maxWidth) {
      current = candidate;
      continue;
    }

    if (!current) {
      // Single word wider than maxWidth
      return { lines: [...lines, word], fits: false };
    }

    lines.push(current);
    if (lines.length === maxLines) {
      return { lines, fits: false };
    }
    current = word;
  }

  if (current) {
    lines.push(current);
  }
  return { lines, fits: lines.length <= maxLines };
}

/**
 * Fits a name in at most 2 lines by gently shrinking font size — never uses "...".
 */
export function fitNameLines(
  name: string,
  maxWidth: number,
  startFontSize: number,
  minFontSize: number,
  setFontSize: (size: number) => void,
  measureWidth: MeasureWidthFn,
): { fontSize: number; lines: string[] } {
  let size = startFontSize;
  while (size >= minFontSize) {
    setFontSize(size);
    const wrapped = wrapWords(name, maxWidth, 2, measureWidth);
    if (wrapped.fits) {
      return { fontSize: size, lines: wrapped.lines };
    }
    size -= 2;
  }
  setFontSize(minFontSize);
  const fallback = wrapWords(name, maxWidth, 2, measureWidth);
  return { fontSize: minFontSize, lines: fallback.lines.slice(0, 2) };
}

/**
 * Wraps a headline up to maxLines lines, shortening strictly at a word or
 * separator boundary when too long (never mid-word and never "...").
 */
export function shortenHeadlineAtBoundary(
  headline: string,
  maxWidth: number,
  maxLines: number,
  measureWidth: MeasureWidthFn,
): string[] {
  const words = tokenizeWords(headline);
  if (words.length === 0) return [];

  const full = wrapWords(headline, maxWidth, maxLines, measureWidth);
  if (full.fits) return full.lines.map(cleanTrailingSeparator).filter(Boolean);

  // Drop trailing words until the remaining phrase fits cleanly
  const lines = full.lines.slice(0, maxLines);
  const lastIdx = lines.length - 1;
  if (lastIdx >= 0) {
    const cleanedLast = cleanTrailingSeparator(lines[lastIdx] ?? '');
    if (cleanedLast) {
      lines[lastIdx] = cleanedLast;
    } else {
      lines.pop();
    }
  }
  return lines.filter(Boolean);
}

/**
 * Wraps or shrinks a display URL so it is NEVER truncated.
 */
export function fitUrlLines(
  displayUrl: string,
  maxWidth: number,
  startFontSize: number,
  minFontSize: number,
  setFontSize: (size: number) => void,
  measureWidth: MeasureWidthFn,
): { fontSize: number; lines: string[] } {
  const cleaned = displayUrl.trim();
  if (!cleaned) return { fontSize: startFontSize, lines: [] };

  // First try single line by shrinking font size slightly
  let size = startFontSize;
  while (size >= minFontSize) {
    setFontSize(size);
    if (measureWidth(cleaned) <= maxWidth) {
      return { fontSize: size, lines: [cleaned] };
    }
    size -= 1;
  }

  // Next, wrap cleanly on '/', '-', or '.' boundaries at minFontSize
  setFontSize(minFontSize);
  const segments = cleaned.split(/([/._-])/g).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const seg of segments) {
    const candidate = current + seg;
    if (measureWidth(candidate) <= maxWidth) {
      current = candidate;
    } else if (current) {
      lines.push(current);
      current = seg;
    } else {
      // Single indivisible segment wider than maxWidth: break by grapheme so nothing is lost
      let chunk = '';
      for (const ch of Array.from(seg)) {
        if (measureWidth(chunk + ch) <= maxWidth) {
          chunk += ch;
        } else {
          if (chunk) lines.push(chunk);
          chunk = ch;
        }
      }
      current = chunk;
    }
  }
  if (current) lines.push(current);

  return { fontSize: minFontSize, lines };
}

function drawPinIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.8, size * 0.11);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const r = size * 0.36;
  ctx.beginPath();
  ctx.arc(cx, cy - size * 0.08, r, Math.PI, 0, false);
  ctx.bezierCurveTo(
    cx + r,
    cy + size * 0.18,
    cx + size * 0.12,
    cy + size * 0.34,
    cx,
    cy + size * 0.44,
  );
  ctx.bezierCurveTo(
    cx - size * 0.12,
    cy + size * 0.34,
    cx - r,
    cy + size * 0.18,
    cx - r,
    cy - size * 0.08,
  );
  ctx.closePath();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy - size * 0.08, r * 0.38, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawLogo(
  ctx: CanvasRenderingContext2D,
  iconImg: HTMLImageElement | null,
  x: number,
  y: number,
  iconSize: number,
  fontSize: number,
  palette: ShareCardPalette,
  centered = false,
): number {
  ctx.font = `800 ${fontSize}px ${FONT_STACK}`;
  const jobsW = ctx.measureText('Jobs').width;
  const clickW = ctx.measureText('Click').width;
  const gap = Math.round(iconSize * 0.2);
  const totalW = (iconImg ? iconSize + gap : 0) + jobsW + clickW;
  const startX = centered ? x - totalW / 2 : x;

  if (iconImg) {
    ctx.drawImage(iconImg, startX, y, iconSize, iconSize);
  }
  const textX = startX + (iconImg ? iconSize + gap : 0);
  const baselineY = y + iconSize * 0.76;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = palette.logoJobs;
  ctx.fillText('Jobs', textX, baselineY);
  ctx.fillStyle = palette.logoClick;
  ctx.fillText('Click', textX + jobsW, baselineY);

  return totalW;
}

function drawOpenToWorkBadge(
  ctx: CanvasRenderingContext2D,
  label: string,
  x: number,
  y: number,
  fontSize: number,
  height: number,
  palette: ShareCardPalette,
  centered = false,
): number {
  ctx.font = `600 ${fontSize}px ${FONT_STACK}`;
  const textW = ctx.measureText(label).width;
  const dotR = Math.max(4, Math.round(fontSize * 0.26));
  const padX = Math.round(height * 0.44);
  const gap = Math.round(dotR * 2.2);
  const badgeW = padX * 2 + dotR * 2 + gap + textW;
  const startX = centered ? x - badgeW / 2 : x;

  ctx.fillStyle = palette.statusBg;
  ctx.strokeStyle = palette.statusBorder;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(startX, y, badgeW, height, height / 2);
  ctx.fill();
  ctx.stroke();

  const dotCx = startX + padX + dotR;
  const dotCy = y + height / 2;
  ctx.fillStyle = palette.statusDot;
  ctx.beginPath();
  ctx.arc(dotCx, dotCy, dotR, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = palette.statusText;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, dotCx + dotR + gap, dotCy + 0.5);
  ctx.textBaseline = 'alphabetic';

  return badgeW;
}

function drawAvatar(
  ctx: CanvasRenderingContext2D,
  photoImg: HTMLImageElement | null,
  initials: string,
  x: number,
  y: number,
  size: number,
  radius: number,
  palette: ShareCardPalette,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, size, size, radius);
  ctx.clip();

  if (photoImg) {
    // Center-crop ("object-fit: cover") so portrait/landscape photos never stretch
    const scale = Math.max(size / photoImg.naturalWidth, size / photoImg.naturalHeight);
    const drawW = photoImg.naturalWidth * scale;
    const drawH = photoImg.naturalHeight * scale;
    const drawX = x + (size - drawW) / 2;
    const drawY = y + (size - drawH) / 2;
    ctx.drawImage(photoImg, drawX, drawY, drawW, drawH);
  } else {
    ctx.fillStyle = palette.avatarBg;
    ctx.fillRect(x, y, size, size);
    ctx.fillStyle = palette.avatarText;
    const initFont = Math.round(size * (initials.length > 1 ? 0.36 : 0.44));
    ctx.font = `700 ${initFont}px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials, x + size / 2, y + size / 2 + 2);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }
  ctx.restore();

  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, size, size, radius);
  ctx.stroke();
}

function measureSkillRows(
  skills: readonly string[],
  maxWidth: number,
  fontSize: number,
  padX: number,
  gap: number,
  ctx: CanvasRenderingContext2D,
): Array<Array<{ label: string; width: number }>> {
  ctx.font = `600 ${fontSize}px ${FONT_STACK}`;
  const rows: Array<Array<{ label: string; width: number }>> = [];
  let currentRow: Array<{ label: string; width: number }> = [];
  let currentW = 0;

  for (const label of skills) {
    const rawW = ctx.measureText(label).width + padX * 2;
    const width = Math.min(rawW, maxWidth);
    const nextW = currentRow.length === 0 ? width : currentW + gap + width;
    if (currentRow.length > 0 && nextW > maxWidth) {
      rows.push(currentRow);
      currentRow = [{ label, width }];
      currentW = width;
    } else {
      currentRow.push({ label, width });
      currentW = nextW;
    }
  }
  if (currentRow.length > 0) rows.push(currentRow);
  return rows;
}

function drawSkillsRows(
  ctx: CanvasRenderingContext2D,
  rows: Array<Array<{ label: string; width: number }>>,
  x: number,
  y: number,
  maxWidth: number,
  fontSize: number,
  chipH: number,
  gap: number,
  rowGap: number,
  palette: ShareCardPalette,
  centered = false,
): number {
  ctx.font = `600 ${fontSize}px ${FONT_STACK}`;
  let curY = y;
  for (const row of rows) {
    const rowW = row.reduce((sum, item, idx) => sum + item.width + (idx > 0 ? gap : 0), 0);
    let curX = centered ? x + (maxWidth - rowW) / 2 : x;
    for (const item of row) {
      ctx.fillStyle = palette.chipBg;
      ctx.strokeStyle = palette.chipBorder;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(curX, curY, item.width, chipH, chipH / 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = palette.chipText;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.label, curX + item.width / 2, curY + chipH / 2 + 0.5, item.width - 20);
      curX += item.width + gap;
    }
    curY += chipH + rowGap;
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  return curY - y - rowGap;
}

async function ensureFontsReady(): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts) {
    try {
      await Promise.allSettled([
        document.fonts.load(`400 20px "Inter Variable"`),
        document.fonts.load(`600 24px "Inter Variable"`),
        document.fonts.load(`800 40px "Inter Variable"`),
        document.fonts.load(`500 24px "Noto Sans Devanagari Variable"`),
        document.fonts.load(`700 32px "Noto Sans Devanagari Variable"`),
      ]);
      await document.fonts.ready;
    } catch {
      // Ignore font readiness errors in non-standard environments
    }
  }
}

export async function renderShareCardToCanvas(
  canvas: HTMLCanvasElement,
  data: ShareCardData,
  style: ShareCardStyle,
  size: ShareCardSize,
  labels: ShareCardLabels = DEFAULT_SHARE_CARD_LABELS,
): Promise<void> {
  await ensureFontsReady();

  const { width, height } = SHARE_CARD_DIMENSIONS[size];
  const palette = STYLE_PALETTES[style];
  const content = resolveShareCardContent(data);

  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('CANVAS_UNAVAILABLE');

  const qrPixelSize = size === 'portrait' ? 256 : 220;
  const [iconImg, photoImg, qrDataUrl] = await Promise.all([
    loadImage(JOBSCLICK_ICON_DATA_URI),
    content.photoUrl ? loadImage(content.photoUrl) : Promise.resolve(null),
    content.publicUrl ? generateQrDataUrl(content.publicUrl, qrPixelSize * 2).catch(() => '') : Promise.resolve(''),
  ]);
  const qrImg = qrDataUrl ? await loadImage(qrDataUrl) : null;

  // Outer canvas background
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // Inner card surface
  const outerPad = size === 'portrait' ? 44 : 34;
  const cardX = outerPad;
  const cardY = outerPad;
  const cardW = width - outerPad * 2;
  const cardH = height - outerPad * 2;
  const cardRadius = size === 'portrait' ? 36 : 30;

  ctx.save();
  if (style !== 'dark') {
    ctx.shadowColor = 'rgba(15, 23, 42, 0.06)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
  }
  ctx.fillStyle = palette.surface;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, cardRadius);
  ctx.fill();
  ctx.restore();

  // Optional subtle top brand accent stripe on warm & dark themes
  if (style !== 'minimal') {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, cardRadius);
    ctx.clip();
    const grad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY);
    grad.addColorStop(0, palette.accentStart);
    grad.addColorStop(1, palette.accentEnd);
    ctx.fillStyle = grad;
    ctx.fillRect(cardX, cardY, cardW, 7);
    ctx.restore();
  }

  // Card border
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, cardRadius);
  ctx.stroke();

  if (size === 'landscape') {
    renderLandscape(ctx, cardX, cardY, cardW, cardH, palette, content, labels, iconImg, photoImg, qrImg);
  } else {
    renderPortrait(ctx, cardX, cardY, cardW, cardH, palette, content, labels, iconImg, photoImg, qrImg);
  }
}

function renderLandscape(
  ctx: CanvasRenderingContext2D,
  cardX: number,
  cardY: number,
  cardW: number,
  cardH: number,
  palette: ShareCardPalette,
  content: ResolvedShareCardContent,
  labels: ShareCardLabels,
  iconImg: HTMLImageElement | null,
  photoImg: HTMLImageElement | null,
  qrImg: HTMLImageElement | null,
): void {
  const padX = 56;
  const padY = 48;
  const dividerX = cardX + cardW - 352;
  const leftX = cardX + padX;
  const leftW = dividerX - leftX - 44;

  // Vertical divider separating content (left) and QR (right)
  ctx.strokeStyle = palette.divider;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(dividerX, cardY + padY);
  ctx.lineTo(dividerX, cardY + cardH - padY);
  ctx.stroke();

  // Top bar inside left column: Logo + optional Open to work pill
  const topY = cardY + padY;
  drawLogo(ctx, iconImg, leftX, topY, 38, 28, palette, false);
  if (content.openToWork) {
    ctx.font = `600 16px ${FONT_STACK}`;
    const estBadgeW = ctx.measureText(labels.openToWorkLabel).width + 44;
    drawOpenToWorkBadge(
      ctx,
      labels.openToWorkLabel,
      leftX + leftW - estBadgeW,
      topY + 3,
      16,
      34,
      palette,
      false,
    );
  }

  // Measure left-column body blocks so missing items collapse with zero gaps
  const avatarSize = 104;
  const identityGap = 28;
  const textX = leftX + avatarSize + identityGap;
  const textW = leftW - avatarSize - identityGap;

  const fittedName = fitNameLines(
    content.fullName,
    textW,
    40,
    28,
    (s) => {
      ctx.font = `800 ${s}px ${FONT_STACK}`;
    },
    (t) => ctx.measureText(t).width,
  );
  const nameLineH = Math.round(fittedName.fontSize * 1.18);

  const headlineFont = 21;
  ctx.font = `500 ${headlineFont}px ${FONT_STACK}`;
  const headlineLines = content.headline
    ? shortenHeadlineAtBoundary(content.headline, textW, 2, (t) => ctx.measureText(t).width)
    : [];
  const headlineLineH = Math.round(headlineFont * 1.32);

  const locationFont = 19;
  ctx.font = `500 ${locationFont}px ${FONT_STACK}`;
  const metaLines: string[] = [];
  if (content.location && content.totalExperience) {
    const combined = `${content.location}  ·  ${content.totalExperience}`;
    const iconOffset = 26;
    if (ctx.measureText(combined).width + iconOffset <= textW) {
      metaLines.push(combined);
    } else {
      metaLines.push(content.location, content.totalExperience);
    }
  } else if (content.location) {
    metaLines.push(content.location);
  } else if (content.totalExperience) {
    metaLines.push(content.totalExperience);
  }
  const metaLineH = 26;
  const locationH = metaLines.length > 0 ? metaLines.length * metaLineH : 0;

  let textBlockH = fittedName.lines.length * nameLineH;
  if (headlineLines.length > 0) textBlockH += 10 + headlineLines.length * headlineLineH;
  if (locationH > 0) textBlockH += 10 + locationH;
  const identityH = Math.max(avatarSize, textBlockH);

  const skillFont = 17;
  const skillH = 38;
  const skillRows =
    content.topSkills.length > 0
      ? measureSkillRows(content.topSkills, leftW, skillFont, 18, 10, ctx)
      : [];
  const skillsBlockH = skillRows.length > 0 ? skillRows.length * skillH + (skillRows.length - 1) * 10 : 0;

  const projectBoxH = content.featuredProject ? (content.featuredProject.summary ? 98 : 68) : 0;

  let totalBodyH = identityH;
  if (skillsBlockH > 0) totalBodyH += 26 + skillsBlockH;
  if (projectBoxH > 0) totalBodyH += 26 + projectBoxH;

  const bodyStartY = topY + 56;
  const bodyAvailH = cardY + cardH - padY - bodyStartY;
  let curY = bodyStartY + Math.max(0, Math.round((bodyAvailH - totalBodyH) / 2));

  // Identity row
  drawAvatar(ctx, photoImg, content.initials, leftX, curY + Math.round((identityH - avatarSize) / 2), avatarSize, 26, palette);

  let ty = curY + Math.round((identityH - textBlockH) / 2);
  ctx.fillStyle = palette.text;
  ctx.font = `800 ${fittedName.fontSize}px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  for (const line of fittedName.lines) {
    ctx.fillText(line, textX, ty);
    ty += nameLineH;
  }

  if (headlineLines.length > 0) {
    ty += 10;
    ctx.fillStyle = palette.muted;
    ctx.font = `500 ${headlineFont}px ${FONT_STACK}`;
    for (const line of headlineLines) {
      ctx.fillText(line, textX, ty);
      ty += headlineLineH;
    }
  }

  if (metaLines.length > 0) {
    ty += 10;
    if (content.location) {
      drawPinIcon(ctx, textX + 9, ty + 11, 18, palette.accent);
    }
    ctx.fillStyle = palette.muted;
    ctx.font = `500 ${locationFont}px ${FONT_STACK}`;
    metaLines.forEach((line, idx) => {
      const lineX = idx === 0 && content.location ? textX + 26 : textX;
      ctx.fillText(line, lineX, ty + 1 + idx * metaLineH, textW - (idx === 0 && content.location ? 26 : 0));
    });
  }
  ctx.textBaseline = 'alphabetic';

  curY += identityH;

  // Skills row
  if (skillRows.length > 0) {
    curY += 26;
    drawSkillsRows(ctx, skillRows, leftX, curY, leftW, skillFont, skillH, 10, 10, palette, false);
    curY += skillsBlockH;
  }

  // Featured project strip
  if (content.featuredProject) {
    curY += 26;
    ctx.fillStyle = palette.projectBg;
    ctx.strokeStyle = palette.projectBorder;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(leftX, curY, leftW, projectBoxH, 18);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = palette.accent;
    ctx.font = `700 13px ${FONT_STACK}`;
    ctx.textBaseline = 'top';
    ctx.fillText(labels.featuredProjectLabel.toUpperCase(), leftX + 20, curY + 14);

    ctx.fillStyle = palette.text;
    ctx.font = `700 20px ${FONT_STACK}`;
    const pTitle = shortenHeadlineAtBoundary(
      content.featuredProject.title,
      leftW - 40,
      1,
      (t) => ctx.measureText(t).width,
    )[0] ?? content.featuredProject.title;
    ctx.fillText(pTitle, leftX + 20, curY + 36);

    if (content.featuredProject.summary) {
      ctx.fillStyle = palette.muted;
      ctx.font = `400 16px ${FONT_STACK}`;
      const pSummary = shortenHeadlineAtBoundary(
        content.featuredProject.summary,
        leftW - 40,
        1,
        (t) => ctx.measureText(t).width,
      )[0] ?? '';
      if (pSummary) {
        ctx.fillText(pSummary, leftX + 20, curY + 64);
      }
    }
    ctx.textBaseline = 'alphabetic';
  }

  // Right column: white QR plate + caption + full URL
  const rightAreaX = dividerX;
  const rightAreaW = cardX + cardW - dividerX;
  const rightCenterX = rightAreaX + rightAreaW / 2;
  const urlMaxW = rightAreaW - 44;

  const qrSize = 220;
  const qrPlateSize = qrSize + 32;
  const fittedUrl = fitUrlLines(
    content.displayUrl,
    urlMaxW,
    17,
    13,
    (s) => {
      ctx.font = `600 ${s}px ${FONT_STACK}`;
    },
    (t) => ctx.measureText(t).width,
  );
  const urlLineH = Math.round(fittedUrl.fontSize * 1.32);

  const rightTotalH = qrPlateSize + 24 + 24 + 10 + fittedUrl.lines.length * urlLineH;
  const rightStartY = cardY + Math.round((cardH - rightTotalH) / 2);

  const plateX = rightCenterX - qrPlateSize / 2;
  const plateY = rightStartY;

  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = palette.qrPlateBorder;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(plateX, plateY, qrPlateSize, qrPlateSize, 24);
  ctx.fill();
  ctx.stroke();

  if (qrImg) {
    ctx.drawImage(qrImg, plateX + 16, plateY + 16, qrSize, qrSize);
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = palette.text;
  ctx.font = `700 18px ${FONT_STACK}`;
  ctx.fillText(labels.scanToViewPortfolio, rightCenterX, plateY + qrPlateSize + 22, urlMaxW);

  ctx.fillStyle = palette.muted;
  ctx.font = `600 ${fittedUrl.fontSize}px ${FONT_STACK}`;
  let urlY = plateY + qrPlateSize + 54;
  for (const line of fittedUrl.lines) {
    ctx.fillText(line, rightCenterX, urlY);
    urlY += urlLineH;
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

function renderPortrait(
  ctx: CanvasRenderingContext2D,
  cardX: number,
  cardY: number,
  cardW: number,
  cardH: number,
  palette: ShareCardPalette,
  content: ResolvedShareCardContent,
  labels: ShareCardLabels,
  iconImg: HTMLImageElement | null,
  photoImg: HTMLImageElement | null,
  qrImg: HTMLImageElement | null,
): void {
  const centerX = cardX + cardW / 2;
  const contentW = cardW - 128;
  const leftX = centerX - contentW / 2;

  // Measure every present block first so missing items collapse with zero gaps
  const logoH = 44;
  const badgeH = content.openToWork ? 40 : 0;
  const avatarSize = 152;

  const fittedName = fitNameLines(
    content.fullName,
    contentW,
    54,
    36,
    (s) => {
      ctx.font = `800 ${s}px ${FONT_STACK}`;
    },
    (t) => ctx.measureText(t).width,
  );
  const nameLineH = Math.round(fittedName.fontSize * 1.24);
  const nameH = fittedName.lines.length * nameLineH;

  const headlineFont = 27;
  ctx.font = `500 ${headlineFont}px ${FONT_STACK}`;
  const headlineLines = content.headline
    ? shortenHeadlineAtBoundary(content.headline, contentW, 2, (t) => ctx.measureText(t).width)
    : [];
  const headlineLineH = Math.round(headlineFont * 1.32);
  const headlineH = headlineLines.length * headlineLineH;

  const locationFont = 23;
  ctx.font = `500 ${locationFont}px ${FONT_STACK}`;
  const portraitMetaLines: string[] = [];
  if (content.location && content.totalExperience) {
    const combined = `${content.location}  ·  ${content.totalExperience}`;
    if (ctx.measureText(combined).width + 28 <= contentW) {
      portraitMetaLines.push(combined);
    } else {
      portraitMetaLines.push(content.location, content.totalExperience);
    }
  } else if (content.location) {
    portraitMetaLines.push(content.location);
  } else if (content.totalExperience) {
    portraitMetaLines.push(content.totalExperience);
  }
  const portraitMetaLineH = 31;
  const locationH = portraitMetaLines.length > 0 ? portraitMetaLines.length * portraitMetaLineH : 0;

  const skillFont = 21;
  const skillH = 46;
  const skillRows =
    content.topSkills.length > 0
      ? measureSkillRows(content.topSkills, contentW, skillFont, 22, 12, ctx)
      : [];
  const skillsH = skillRows.length > 0 ? skillRows.length * skillH + (skillRows.length - 1) * 12 : 0;

  const projectBoxH = content.featuredProject ? (content.featuredProject.summary ? 122 : 84) : 0;

  const qrSize = 256;
  const qrPlateSize = qrSize + 40;
  const fittedUrl = fitUrlLines(
    content.displayUrl,
    contentW,
    22,
    16,
    (s) => {
      ctx.font = `600 ${s}px ${FONT_STACK}`;
    },
    (t) => ctx.measureText(t).width,
  );
  const urlLineH = Math.round(fittedUrl.fontSize * 1.34);
  const qrSectionH = qrPlateSize + 24 + 28 + 10 + fittedUrl.lines.length * urlLineH;

  // Compute total height with clean gaps between only the visible blocks
  let totalH = logoH;
  if (badgeH > 0) totalH += 20 + badgeH;
  totalH += 34 + avatarSize;
  totalH += 28 + nameH;
  if (headlineH > 0) totalH += 14 + headlineH;
  if (locationH > 0) totalH += 14 + locationH;
  if (skillsH > 0) totalH += 28 + skillsH;
  if (projectBoxH > 0) totalH += 28 + projectBoxH;
  totalH += 36 + 1 + 36; // divider + breathing room before QR
  totalH += qrSectionH;

  // If tall content slightly exceeds inner card height, tighten vertical spacing proportionally
  const maxInnerH = cardH - 88;
  const scaleGap = totalH > maxInnerH ? Math.max(0.45, (maxInnerH - (totalH - 220)) / 220) : 1;
  const g = (n: number) => Math.round(n * scaleGap);

  let effectiveTotal = logoH;
  if (badgeH > 0) effectiveTotal += g(20) + badgeH;
  effectiveTotal += g(34) + avatarSize;
  effectiveTotal += g(28) + nameH;
  if (headlineH > 0) effectiveTotal += g(14) + headlineH;
  if (locationH > 0) effectiveTotal += g(14) + locationH;
  if (skillsH > 0) effectiveTotal += g(28) + skillsH;
  if (projectBoxH > 0) effectiveTotal += g(28) + projectBoxH;
  effectiveTotal += g(36) + 1 + g(36);
  effectiveTotal += qrSectionH;

  let curY = cardY + Math.max(40, Math.round((cardH - effectiveTotal) / 2));

  // Centered brand logo
  drawLogo(ctx, iconImg, centerX, curY, logoH, 32, palette, true);
  curY += logoH;

  // Optional "Open to work" pill
  if (badgeH > 0) {
    curY += g(20);
    drawOpenToWorkBadge(ctx, labels.openToWorkLabel, centerX, curY, 19, badgeH, palette, true);
    curY += badgeH;
  }

  // Centered avatar / initials
  curY += g(34);
  drawAvatar(ctx, photoImg, content.initials, centerX - avatarSize / 2, curY, avatarSize, 34, palette);
  curY += avatarSize;

  // Centered name (up to 2 lines, never "...")
  curY += g(28);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = palette.text;
  ctx.font = `800 ${fittedName.fontSize}px ${FONT_STACK}`;
  for (const line of fittedName.lines) {
    ctx.fillText(line, centerX, curY);
    curY += nameLineH;
  }

  // Optional headline (up to 2 lines, shortened at word/separator)
  if (headlineLines.length > 0) {
    curY += g(14);
    ctx.fillStyle = palette.muted;
    ctx.font = `500 ${headlineFont}px ${FONT_STACK}`;
    for (const line of headlineLines) {
      ctx.fillText(line, centerX, curY);
      curY += headlineLineH;
    }
  }

  // Optional location + total experience (wraps to second line if long, never clips)
  if (portraitMetaLines.length > 0) {
    curY += g(14);
    ctx.font = `500 ${locationFont}px ${FONT_STACK}`;
    portraitMetaLines.forEach((line, idx) => {
      if (idx === 0 && content.location) {
        const lineW = ctx.measureText(line).width;
        const totalLineW = 28 + lineW;
        const startX = centerX - totalLineW / 2;
        drawPinIcon(ctx, startX + 10, curY + 13, 21, palette.accent);
        ctx.textAlign = 'left';
        ctx.fillStyle = palette.muted;
        ctx.fillText(line, startX + 28, curY + 1);
        ctx.textAlign = 'center';
      } else {
        ctx.fillStyle = palette.muted;
        ctx.fillText(line, centerX, curY + 1, contentW);
      }
      curY += portraitMetaLineH;
    });
  }

  // Optional top 3 skills
  if (skillRows.length > 0) {
    curY += g(28);
    drawSkillsRows(ctx, skillRows, leftX, curY, contentW, skillFont, skillH, 12, 12, palette, true);
    curY += skillsH;
  }

  // Restore centered text alignment after drawSkillsRows resets it to 'left'
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  // Optional featured project card
  if (content.featuredProject) {
    curY += g(28);
    ctx.fillStyle = palette.projectBg;
    ctx.strokeStyle = palette.projectBorder;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(leftX, curY, contentW, projectBoxH, 20);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = palette.accent;
    ctx.font = `700 15px ${FONT_STACK}`;
    ctx.fillText(labels.featuredProjectLabel.toUpperCase(), centerX, curY + 18, contentW - 48);

    ctx.fillStyle = palette.text;
    ctx.font = `700 24px ${FONT_STACK}`;
    const pTitle = shortenHeadlineAtBoundary(
      content.featuredProject.title,
      contentW - 48,
      1,
      (t) => ctx.measureText(t).width,
    )[0] ?? content.featuredProject.title;
    ctx.fillText(pTitle, centerX, curY + 48, contentW - 48);

    if (content.featuredProject.summary) {
      ctx.fillStyle = palette.muted;
      ctx.font = `400 18px ${FONT_STACK}`;
      const pSummary = shortenHeadlineAtBoundary(
        content.featuredProject.summary,
        contentW - 48,
        1,
        (t) => ctx.measureText(t).width,
      )[0] ?? '';
      if (pSummary) {
        ctx.fillText(pSummary, centerX, curY + 84, contentW - 48);
      }
    }
    curY += projectBoxH;
  }

  // Centered subtle divider
  curY += g(36);
  ctx.strokeStyle = palette.divider;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(centerX - 180, curY);
  ctx.lineTo(centerX + 180, curY);
  ctx.stroke();
  curY += g(36);

  // Centered QR plate below content
  const plateX = centerX - qrPlateSize / 2;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = palette.qrPlateBorder;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(plateX, curY, qrPlateSize, qrPlateSize, 28);
  ctx.fill();
  ctx.stroke();

  if (qrImg) {
    ctx.drawImage(qrImg, plateX + 20, curY + 20, qrSize, qrSize);
  }
  curY += qrPlateSize + 24;

  // Caption + full display URL (wrapped/shrunk, never truncated)
  ctx.fillStyle = palette.text;
  ctx.font = `700 22px ${FONT_STACK}`;
  ctx.fillText(labels.scanToViewPortfolio, centerX, curY, contentW);
  curY += 36;

  ctx.fillStyle = palette.muted;
  ctx.font = `600 ${fittedUrl.fontSize}px ${FONT_STACK}`;
  for (const line of fittedUrl.lines) {
    ctx.fillText(line, centerX, curY);
    curY += urlLineH;
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

export async function renderShareCardPng(
  data: ShareCardData,
  style: ShareCardStyle,
  size: ShareCardSize,
  labels: ShareCardLabels = DEFAULT_SHARE_CARD_LABELS,
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  await renderShareCardToCanvas(canvas, data, style, size, labels);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('PNG_EXPORT_FAILED'));
    }, 'image/png');
  });
}
