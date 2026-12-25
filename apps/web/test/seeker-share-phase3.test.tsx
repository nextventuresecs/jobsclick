import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import enMessages from '../messages/en.json';
import hiMessages from '../messages/hi.json';
import {
  getShareChannelUrls,
  SHARE_CARD_DIMENSIONS,
} from '../src/components/workspaces/seeker/shareCardHelpers';

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  return {
    ...actual,
    useState: (initial: unknown) => [
      typeof initial === 'function' ? (initial as () => unknown)() : initial,
      vi.fn(),
    ],
    useMemo: (factory: () => unknown) => factory(),
    useEffect: vi.fn(),
  };
});

vi.mock('next-intl', () => ({
  useTranslations: (ns: string) => (key: string) => `${ns}.${key}`,
}));

import { ShareProfileSheet } from '../src/components/workspaces/seeker/ShareProfileSheet';

function flattenText(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(flattenText).join(' ');
  if (React.isValidElement(node)) {
    return flattenText((node.props as Record<string, unknown>)['children'] as React.ReactNode);
  }
  return '';
}

const sampleData = {
  fullName: 'Rahul Sharma',
  headline: 'ITI Electrician',
  location: 'Indore, MP',
  topSkills: ['Wiring', 'PLC', 'Safety', 'ExtraSkillShouldBeHidden'],
  publicUrl: 'https://jobsclick.in/p/rahul-sharma',
};

describe('Phase 3 Share Sheet & Card Helpers', () => {
  it('defines landscape and portrait export dimensions', () => {
    expect(SHARE_CARD_DIMENSIONS.landscape).toEqual({ width: 1200, height: 630 });
    expect(SHARE_CARD_DIMENSIONS.portrait).toEqual({ width: 1080, height: 1920 });
  });

  it('builds share URLs and scrubs phone/email from name', () => {
    const urls = getShareChannelUrls('https://jobsclick.in/p/rahul', 'Rahul +91 9876543210 rahul@test.com');
    expect(urls.whatsapp).toContain('https://wa.me/?text=');
    expect(urls.whatsapp).not.toContain('9876543210');
    expect(urls.whatsapp).not.toContain('rahul%40test.com');
    expect(urls.linkedin).toContain('linkedin.com/sharing');
    expect(urls.x).toContain('twitter.com/intent/tweet');
    expect(urls.facebook).toContain('facebook.com/sharer');
    expect(urls.telegram).toContain('t.me/share/url');
    expect(urls.email).toContain('mailto:?subject=');
  });

  it('blocks sharing and offers Make public when profile is private', () => {
    const tree = ShareProfileSheet({
      open: true,
      isPublic: false,
      data: sampleData,
      onClose: vi.fn(),
      onRequestMakePublic: vi.fn(),
    });
    const text = flattenText(tree);
    expect(text).toContain('sharePrivateTitle');
    expect(text).toContain('shareMakePublicCta');
    expect(text).not.toContain('shareDownloadPng');
    expect(text).not.toContain('WhatsApp');
  });

  it('renders top 3 skills, all channels, and Instagram image guidance when public', () => {
    const tree = ShareProfileSheet({
      open: true,
      isPublic: true,
      data: sampleData,
      onClose: vi.fn(),
    });
    const text = flattenText(tree);
    expect(text).toContain('Wiring');
    expect(text).toContain('PLC');
    expect(text).toContain('Safety');
    expect(text).not.toContain('ExtraSkillShouldBeHidden');
    expect(text).toContain('WhatsApp');
    expect(text).toContain('LinkedIn');
    expect(text).toContain('Telegram');
    expect(text).toContain('shareInstagramHint');
  });

  it('maintains EN/HI parity for all share keys', () => {
    expect(Object.keys(enMessages.SeekerWorkspace).sort()).toEqual(
      Object.keys(hiMessages.SeekerWorkspace).sort(),
    );
  });
});
