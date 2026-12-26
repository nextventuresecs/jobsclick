import QRCode from 'qrcode';
import { scrubPublicText } from '@indian-job-portal/validation';

export type ShareCardStyle = 'minimal' | 'warm' | 'dark';
export type ShareCardSize = 'landscape' | 'portrait';

export interface ShareCardData {
  readonly fullName: string;
  readonly headline: string;
  readonly location: string;
  readonly topSkills: readonly string[];
  readonly photoUrl?: string;
  readonly publicUrl: string;
}

export const SHARE_CARD_DIMENSIONS: Record<ShareCardSize, { width: number; height: number }> = {
  landscape: { width: 1200, height: 630 },
  portrait: { width: 1080, height: 1920 },
};

const STYLE_PALETTES: Record<
  ShareCardStyle,
  { bg: string; surface: string; border: string; text: string; muted: string; accent: string; chipBg: string; chipText: string }
> = {
  minimal: {
    bg: '#FAFAFA',
    surface: '#FFFFFF',
    border: '#E4E4E7',
    text: '#09090B',
    muted: '#52525B',
    accent: '#C2410C',
    chipBg: '#F4F4F5',
    chipText: '#18181B',
  },
  warm: {
    bg: '#FFF8F4',
    surface: '#FFFFFF',
    border: '#FED7AA',
    text: '#09090B',
    muted: '#7C2D12',
    accent: '#C2410C',
    chipBg: '#FFF0E5',
    chipText: '#9A3412',
  },
  dark: {
    bg: '#18181B',
    surface: '#27272A',
    border: '#3F3F46',
    text: '#FFFFFF',
    muted: '#D4D4D8',
    accent: '#F97316',
    chipBg: '#3F3F46',
    chipText: '#FFFFFF',
  },
};

export function getShareChannelUrls(publicUrl: string, name: string): {
  whatsapp: string;
  linkedin: string;
  x: string;
  facebook: string;
  telegram: string;
  email: string;
} {
  const safeName = scrubPublicText(name);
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

export function getSharePalette(style: ShareCardStyle) {
  return STYLE_PALETTES[style];
}

export async function generateQrDataUrl(url: string, size = 240): Promise<string> {
  return QRCode.toDataURL(url, {
    width: size,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#09090B', light: '#FFFFFF' },
  });
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function renderShareCardPng(
  data: ShareCardData,
  style: ShareCardStyle,
  size: ShareCardSize,
): Promise<Blob> {
  const { width, height } = SHARE_CARD_DIMENSIONS[size];
  const palette = STYLE_PALETTES[style];
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('CANVAS_UNAVAILABLE');

  // Background
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // Inner card
  const pad = size === 'portrait' ? 72 : 56;
  ctx.fillStyle = palette.surface;
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(pad, pad, width - pad * 2, height - pad * 2, 32);
  ctx.fill();
  ctx.stroke();

  const innerX = pad + 64;
  let y = pad + 88;

  // Brand label
  ctx.fillStyle = palette.accent;
  ctx.font = '700 32px Inter, sans-serif';
  ctx.fillText('JobsClick', innerX, y);
  y += size === 'portrait' ? 120 : 88;

  // Avatar or monogram
  const avatarSize = size === 'portrait' ? 160 : 120;
  const loadedPhoto = data.photoUrl ? await loadImage(data.photoUrl) : null;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(innerX, y, avatarSize, avatarSize, 28);
  ctx.clip();
  if (loadedPhoto) {
    ctx.drawImage(loadedPhoto, innerX, y, avatarSize, avatarSize);
  } else {
    ctx.fillStyle = '#FFF0E5';
    ctx.fillRect(innerX, y, avatarSize, avatarSize);
    ctx.fillStyle = palette.accent;
    ctx.font = `700 ${Math.round(avatarSize * 0.45)}px Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((data.fullName.trim().charAt(0) || 'J').toUpperCase(), innerX + avatarSize / 2, y + avatarSize / 2);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }
  ctx.restore();

  const textX = size === 'portrait' ? innerX : innerX + avatarSize + 36;
  let textY = size === 'portrait' ? y + avatarSize + 72 : y + 48;

  // Name & headline (strictly scrubbed)
  ctx.fillStyle = palette.text;
  ctx.font = `700 ${size === 'portrait' ? 60 : 48}px Inter, "Noto Sans Devanagari", sans-serif`;
  ctx.fillText(scrubPublicText(data.fullName).slice(0, 36), textX, textY);
  textY += size === 'portrait' ? 56 : 44;

  ctx.fillStyle = palette.muted;
  ctx.font = `500 ${size === 'portrait' ? 36 : 28}px Inter, "Noto Sans Devanagari", sans-serif`;
  ctx.fillText(scrubPublicText(data.headline).slice(0, 56), textX, textY);
  textY += size === 'portrait' ? 48 : 38;

  if (data.location) {
    ctx.font = `400 ${size === 'portrait' ? 30 : 24}px Inter, "Noto Sans Devanagari", sans-serif`;
    ctx.fillText(scrubPublicText(data.location).slice(0, 50), textX, textY);
    textY += size === 'portrait' ? 68 : 54;
  }

  // Top 3 skills chips
  const topSkills = data.topSkills.slice(0, 3);
  let chipX = innerX;
  const chipY = size === 'portrait' ? textY + 36 : y + avatarSize + 64;
  ctx.font = `600 ${size === 'portrait' ? 28 : 22}px Inter, "Noto Sans Devanagari", sans-serif`;
  for (const skill of topSkills) {
    const label = scrubPublicText(skill).slice(0, 24);
    const chipW = ctx.measureText(label).width + 44;
    ctx.fillStyle = palette.chipBg;
    ctx.beginPath();
    ctx.roundRect(chipX, chipY, chipW, 54, 16);
    ctx.fill();
    ctx.fillStyle = palette.chipText;
    ctx.fillText(label, chipX + 22, chipY + 36);
    chipX += chipW + 16;
  }

  // QR code
  const qrSize = size === 'portrait' ? 320 : 200;
  const qrDataUrl = await generateQrDataUrl(data.publicUrl, qrSize);
  const qrImg = await loadImage(qrDataUrl);
  const qrX = size === 'portrait' ? (width - qrSize) / 2 : width - pad - qrSize - 56;
  const qrY = size === 'portrait' ? height - pad - qrSize - 170 : height - pad - qrSize - 64;
  if (qrImg) {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(qrX - 16, qrY - 16, qrSize + 32, qrSize + 32, 24);
    ctx.fill();
    ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);
  }

  // Public URL footer
  ctx.fillStyle = palette.muted;
  ctx.font = `500 ${size === 'portrait' ? 26 : 22}px Inter, sans-serif`;
  ctx.fillText(data.publicUrl.slice(0, 56), innerX, height - pad - 56);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('PNG_EXPORT_FAILED'));
    }, 'image/png');
  });
}
