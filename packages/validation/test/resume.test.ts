import { describe, it, expect } from 'vitest';
import {
  formatResumeDate,
  generateResumeSchema,
  normalizeSafeExternalUrl,
  resolveServerResumeStyle,
  RESUME_MAX_PROJECTS,
  RESUME_SECTION_ORDER,
  resumePayloadSchema,
  resumeSelectionQuerySchema,
  stripMarkdownForResume,
} from '../src/resume.js';

describe('Resume Builder Schemas - Issue #30', () => {
  it('validates generateResumeSchema payload', () => {
    const valid = generateResumeSchema.parse({
      template: 'modern',
      seekerId: 'seeker_100',
      customSummary: 'Experienced Tally accountant with 3 years experience',
    });

    expect(valid.template).toBe('modern');
    expect(valid.seekerId).toBe('seeker_100');
  });
});

describe('Digital CV Resume Allow-List & Helpers', () => {
  it('keeps the exact required section order', () => {
    expect(RESUME_SECTION_ORDER).toEqual([
      'summary',
      'skills',
      'experience',
      'projects',
      'education',
      'certifications',
      'languages',
    ]);
  });

  it('parses independent includePhone / includeEmail flags and legacy includeContact', () => {
    const defaults = resumeSelectionQuerySchema.parse({});
    expect(defaults.includePhone).toBe(false);
    expect(defaults.includeEmail).toBe(false);
    expect(defaults.lang).toBe('en');
    expect(defaults.template).toBe('classic');
    expect(defaults.accent).toBe('terracotta');

    const independent = resumeSelectionQuerySchema.parse({
      includePhone: 'true',
      includeEmail: 'false',
      projectIds: 'p1,p2,p3,p4',
      template: 'modern',
      accent: 'navy',
    });
    expect(independent.includePhone).toBe(true);
    expect(independent.includeEmail).toBe(false);
    expect(independent.projectIds).toHaveLength(RESUME_MAX_PROJECTS);
    expect(independent.template).toBe('modern');
    expect(independent.accent).toBe('navy');

    const legacy = resumeSelectionQuerySchema.parse({ includeContact: 'true' });
    expect(legacy.includePhone).toBe(true);
    expect(legacy.includeEmail).toBe(true);
  });

  it('enforces server-side Free vs Pro styling', () => {
    expect(resolveServerResumeStyle('free', 'modern', 'navy')).toEqual({
      template: 'classic',
      accent: 'terracotta',
      showWatermark: true,
      showFooterBranding: true,
    });

    expect(resolveServerResumeStyle('pro', 'modern', 'navy')).toEqual({
      template: 'modern',
      accent: 'navy',
      showWatermark: false,
      showFooterBranding: false,
    });
  });

  it('strips raw markdown syntax cleanly for PDF text', () => {
    const md = '### Backend Developer\n\nI built **APIs** with *TypeScript* and [JobsClick](https://jobsclick.in).\n- Item one\n- Item two';
    const clean = stripMarkdownForResume(md);
    expect(clean).not.toContain('###');
    expect(clean).not.toContain('**');
    expect(clean).toContain('Backend Developer');
    expect(clean).toContain('APIs');
    expect(clean).toContain('TypeScript');
    expect(clean).toContain('JobsClick (https://jobsclick.in)');
    expect(clean).toContain('• Item one');
  });

  it('formats dates as Jan 2025 (EN) / जन 2025 (HI) and preserves bare years', () => {
    expect(formatResumeDate('2025-01', 'en')).toBe('Jan 2025');
    expect(formatResumeDate('2025-01-15', 'en')).toBe('Jan 2025');
    expect(formatResumeDate('01/2025', 'en')).toBe('Jan 2025');
    expect(formatResumeDate('January 2025', 'en')).toBe('Jan 2025');
    expect(formatResumeDate('2025-01', 'hi')).toBe('जन 2025');
    expect(formatResumeDate('2024', 'en')).toBe('2024');
    expect(formatResumeDate('', 'en')).toBeUndefined();
  });

  it('repairs bare URLs and rejects unsafe or legacy /seeker/ URLs', () => {
    expect(normalizeSafeExternalUrl('github.com/ramesh')).toBe('https://github.com/ramesh');
    expect(normalizeSafeExternalUrl('https://jobsclick.in/p/ramesh')).toBe('https://jobsclick.in/p/ramesh');
    expect(normalizeSafeExternalUrl('javascript:alert(1)')).toBeUndefined();
    expect(normalizeSafeExternalUrl('https://indianjobportal.in/seeker/123')).toBeUndefined();
  });

  it('strips unexpected internal IDs from resumePayloadSchema', () => {
    const parsed = resumePayloadSchema.parse({
      id: 'secret-profile-uuid',
      userId: 'secret-user-uuid',
      brand: 'JobsClick',
      locale: 'en',
      fullName: 'Ramesh Kumar',
      isVerified: false,
      selectedSections: ['summary', 'skills'],
      skills: ['Tally'],
      updatedAt: 1700000000000,
    });
    expect('id' in parsed).toBe(false);
    expect('userId' in parsed).toBe(false);
    expect(parsed.style.showWatermark).toBe(true);
    expect(parsed.entitlement.tier).toBe('free');
  });
});
