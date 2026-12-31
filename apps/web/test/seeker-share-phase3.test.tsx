import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import enMessages from '../messages/en.json';
import hiMessages from '../messages/hi.json';
import {
  fitNameLines,
  fitUrlLines,
  formatDisplayUrl,
  getInitials,
  getShareChannelUrls,
  resolveConfiguredPublicUrl,
  resolveShareCardContent,
  SHARE_CARD_DIMENSIONS,
  shortenHeadlineAtBoundary,
} from '../src/components/workspaces/seeker/shareCardHelpers';
import { shouldClearCityOnLocationChange } from '../src/components/workspaces/seeker/SeekerDemographicsFields';

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  return {
    ...actual,
    useState: (initial: unknown) => [
      typeof initial === 'function' ? (initial as () => unknown)() : initial,
      vi.fn(),
    ],
    useMemo: (factory: () => unknown) => factory(),
    useRef: (initial: unknown) => ({ current: initial }),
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
  city: 'Indore',
  state: 'Madhya Pradesh',
  topSkills: ['Wiring', 'PLC', 'Safety', 'ExtraSkillShouldBeHidden'],
  openToWork: true,
  projectsSectionEnabled: true,
  featuredProject: {
    title: 'Industrial Panel Retrofit',
    summary: 'Reduced downtime by 30%',
    visibility: 'public' as const,
    isFeatured: true,
  },
  publicUrl: 'https://jobsclick.in/p/rahul-sharma',
};

describe('Phase 3 Share Sheet & Card Helpers', () => {
  it('defines landscape (1200x630) and portrait (1080x1350) export dimensions', () => {
    expect(SHARE_CARD_DIMENSIONS.landscape).toEqual({ width: 1200, height: 630 });
    expect(SHARE_CARD_DIMENSIONS.portrait).toEqual({ width: 1080, height: 1350 });
  });

  it('builds display URL without http:// or https:// and respects configured site URL', () => {
    expect(formatDisplayUrl('https://jobsclick.in/p/rahul-sharma/')).toBe('jobsclick.in/p/rahul-sharma');
    expect(formatDisplayUrl('http://localhost:3000/p/prathmesh-jagtap19')).toBe('localhost:3000/p/prathmesh-jagtap19');
    expect(resolveConfiguredPublicUrl('Prathmesh-Jagtap19', 'https://app.jobsclick.in/')).toBe(
      'https://app.jobsclick.in/p/prathmesh-jagtap19',
    );
  });

  it('computes initials cleanly for English and Hindi names', () => {
    expect(getInitials('Prathmesh Jagtap')).toBe('PJ');
    expect(getInitials('Rahul')).toBe('R');
    expect(getInitials('राहुल शर्मा')).toBe('रश');
    expect(getInitials('   ')).toBe('J');
  });

  it('scrubs phone and email from every share card field', () => {
    const resolved = resolveShareCardContent({
      fullName: 'Rahul +91 9876543210 rahul@test.com',
      headline: 'Call 9876543210 or mail a@b.co',
      city: 'Mumbai 9876543210',
      state: 'Maharashtra a@b.co',
      totalExperience: '1 yr 1 mo exp 9876543210 a@b.co',
      topSkills: ['React 9876543210', 'Node a@b.co', 'SQL'],
      featuredProject: {
        title: 'API Engine rahul@test.com',
        summary: 'Ping 9876543210 for demo',
        visibility: 'public',
      },
      projectsSectionEnabled: true,
      publicUrl: 'https://jobsclick.in/p/rahul',
    });
    const combined = JSON.stringify(resolved);
    expect(combined).not.toContain('9876543210');
    expect(combined).not.toContain('rahul@test.com');
    expect(combined).not.toContain('a@b.co');
  });

  it('falls back headline to role, dedupes city/state, and handles missing fields cleanly', () => {
    const resolved = resolveShareCardContent({
      fullName: 'Ananya Verma',
      headline: '',
      role: 'Quality Engineer',
      city: 'Mumbai',
      state: 'Mumbai',
      topSkills: [],
      openToWork: false,
      featuredProject: null,
      publicUrl: 'https://jobsclick.in/p/ananya',
    });
    expect(resolved.headline).toBe('Quality Engineer');
    expect(resolved.location).toBe('Mumbai');
    expect(resolved.totalExperience).toBe('');
    expect(resolved.topSkills).toEqual([]);
    expect(resolved.openToWork).toBe(false);
    expect(resolved.photoUrl).toBeUndefined();
    expect(resolved.featuredProject).toBeNull();
  });

  it('hides private, employers_only, deleted, or section-disabled featured projects', () => {
    expect(
      resolveShareCardContent({
        ...sampleData,
        featuredProject: { title: 'Secret', visibility: 'only_me', isFeatured: true },
      }).featuredProject,
    ).toBeNull();

    expect(
      resolveShareCardContent({
        ...sampleData,
        featuredProject: { title: 'Employer Only', visibility: 'employers_only', isFeatured: true },
      }).featuredProject,
    ).toBeNull();

    expect(
      resolveShareCardContent({
        ...sampleData,
        featuredProject: { title: 'Deleted', visibility: 'public', isFeatured: true, deletedAt: '2026-12-01T00:00:00Z' },
      }).featuredProject,
    ).toBeNull();

    expect(
      resolveShareCardContent({
        ...sampleData,
        projectsSectionEnabled: false,
      }).featuredProject,
    ).toBeNull();

    expect(resolveShareCardContent(sampleData).featuredProject?.title).toBe('Industrial Panel Retrofit');
  });

  it('fits long names on up to 2 lines without ellipsis', () => {
    let currentSize = 40;
    const measure = (text: string) => text.length * currentSize * 0.55;
    const result = fitNameLines(
      'Venkatanarasimharajuvaripeta Subramanian Krishnamurthy',
      380,
      40,
      24,
      (s) => {
        currentSize = s;
      },
      measure,
    );
    expect(result.lines.length).toBeLessThanOrEqual(2);
    expect(result.lines.join(' ')).not.toContain('...');
  });

  it('shortens long Hindi and English headlines strictly at word/separator boundaries', () => {
    const measure = (text: string) => text.length * 10;
    const enLines = shortenHeadlineAtBoundary(
      'Senior Backend Engineer | Python, PostgreSQL, REST APIs, Cloud Infrastructure & Reliability',
      320,
      2,
      measure,
    );
    expect(enLines.length).toBeLessThanOrEqual(2);
    expect(enLines.join(' ')).not.toContain('...');
    expect(enLines[enLines.length - 1]).not.toMatch(/[,|;:\-–—]$/);

    const hiLines = shortenHeadlineAtBoundary(
      'वरिष्ठ सॉफ्टवेयर इंजीनियर | पायथन और डेटाबेस विशेषज्ञ जो बड़े पैमाने पर सिस्टम बनाते हैं',
      280,
      2,
      measure,
    );
    expect(hiLines.length).toBeLessThanOrEqual(2);
    expect(hiLines.join(' ')).not.toContain('...');
  });

  it('wraps or shrinks long URLs without ever truncating characters', () => {
    let size = 18;
    const measure = (text: string) => text.length * size * 0.55;
    const longUrl = 'staging.jobsclick.in/p/prathmesh-jagtap-senior-backend-engineer-19';
    const fitted = fitUrlLines(
      longUrl,
      220,
      18,
      12,
      (s) => {
        size = s;
      },
      measure,
    );
    expect(fitted.lines.join('')).toBe(longUrl);
    expect(fitted.lines.join('')).not.toContain('...');
  });

  it('clears stale city when switching states in StateDistrictPicker', () => {
    expect(
      shouldClearCityOnLocationChange(
        { stateCode: 27, stateName: 'Maharashtra' },
        { stateCode: 23, stateName: 'Madhya Pradesh' },
      ),
    ).toBe(true);

    // Same state: changing district keeps city intact
    expect(
      shouldClearCityOnLocationChange(
        { stateCode: 27, stateName: 'Maharashtra' },
        { stateCode: 27, stateName: 'Maharashtra' },
      ),
    ).toBe(false);

    // First-time state selection keeps previously typed city
    expect(
      shouldClearCityOnLocationChange(
        { stateCode: null, stateName: '' },
        { stateCode: 27, stateName: 'Maharashtra' },
      ),
    ).toBe(false);

    // Name-only custom state change still clears city
    expect(
      shouldClearCityOnLocationChange(
        { stateCode: null, stateName: 'Maharashtra' },
        { stateCode: null, stateName: 'Madhya Pradesh' },
      ),
    ).toBe(true);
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

  it('renders top 3 skills, project, open to work, display URL, and channels when public', () => {
    const tree = ShareProfileSheet({
      open: true,
      isPublic: true,
      data: { ...sampleData, totalExperience: '1 yr 1 mo exp' },
      onClose: vi.fn(),
    });
    const text = flattenText(tree);
    expect(text).toContain('Wiring');
    expect(text).toContain('PLC');
    expect(text).toContain('Safety');
    expect(text).not.toContain('ExtraSkillShouldBeHidden');
    expect(text).toContain('1 yr 1 mo exp');
    expect(text).toContain('Industrial Panel Retrofit');
    expect(text).toContain('shareOpenToWork');
    expect(text).toContain('shareScanToViewPortfolio');
    expect(text).toContain('jobsclick.in/p/rahul-sharma');
    expect(text).not.toContain('https://jobsclick.in/p/rahul-sharma');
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
