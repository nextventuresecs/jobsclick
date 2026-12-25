import { describe, expect, it } from 'vitest';
import {
  handleSchema,
  isEligibleForPublicPortfolio,
  isSafePublicUrl,
  portfolioItemSchema,
  publicSeekerPortfolioSchema,
  scrubPublicText,
} from '@indian-job-portal/validation';

describe('Phase 2 Public Portfolio Validation & Hard Invariants', () => {
  it('validates handles and blocks reserved words', () => {
    expect(handleSchema.safeParse('rahul-electrician').success).toBe(true);
    expect(handleSchema.safeParse('admin').success).toBe(false);
    expect(handleSchema.safeParse('jobsclick').success).toBe(false);
    expect(handleSchema.safeParse('ab').success).toBe(false);
    expect(handleSchema.safeParse('rahul--sharma').success).toBe(false);
  });

  it('blocks under-18 and unknown DOB from public portfolio', () => {
    const ref = new Date('2026-12-22T00:00:00Z');
    expect(isEligibleForPublicPortfolio(null, ref)).toBe(false);
    expect(isEligibleForPublicPortfolio('', ref)).toBe(false);
    expect(isEligibleForPublicPortfolio('2010-01-01', ref)).toBe(false); // 16
    expect(isEligibleForPublicPortfolio('2008-12-23', ref)).toBe(false); // 17
    expect(isEligibleForPublicPortfolio('2008-12-22', ref)).toBe(true); // 18 today
    expect(isEligibleForPublicPortfolio('1998-05-14', ref)).toBe(true); // 28
  });

  it('scrubs phone numbers, emails, tel:, mailto:, and wa.me links from public text', () => {
    const raw =
      'Call me at +91 98765 43210 or rahul@example.com or tel:9876543210 or mailto:a@b.com or https://wa.me/919876543210';
    const cleaned = scrubPublicText(raw);
    expect(cleaned).not.toContain('98765');
    expect(cleaned).not.toContain('rahul@example.com');
    expect(cleaned).not.toContain('tel:');
    expect(cleaned).not.toContain('mailto:');
    expect(cleaned).not.toContain('wa.me');
  });

  it('blocks unsafe public URLs', () => {
    expect(isSafePublicUrl('https://example.com/project')).toBe(true);
    expect(isSafePublicUrl('tel:+919876543210')).toBe(false);
    expect(isSafePublicUrl('mailto:test@example.com')).toBe(false);
    expect(isSafePublicUrl('https://wa.me/919876543210')).toBe(false);
    expect(isSafePublicUrl('https://api.whatsapp.com/send?phone=919876543210')).toBe(false);
    expect(isSafePublicUrl('javascript:alert(1)')).toBe(false);
  });

  it('requires clientDisplayConfirmed when clientName is provided', () => {
    const missingConsent = portfolioItemSchema.safeParse({
      id: 'item-1',
      title: 'Factory Panel Wiring',
      clientName: 'Tata Motors',
      clientDisplayConfirmed: false,
    });
    expect(missingConsent.success).toBe(false);

    const withConsent = portfolioItemSchema.safeParse({
      id: 'item-1',
      title: 'Factory Panel Wiring',
      clientName: 'Tata Motors',
      clientDisplayConfirmed: true,
    });
    expect(withConsent.success).toBe(true);
  });

  it('strips private and sensitive fields via strict publicSeekerPortfolioSchema allow-list', () => {
    const payloadWithLeaks = {
      handle: 'rahul-sharma',
      fullName: 'Rahul Sharma',
      city: 'Indore',
      availability: 'open',
      indexable: false,
      skills: ['Wiring'],
      publicSections: {
        showcase: true,
        skills: true,
        experience: true,
        education: true,
        certifications: true,
        social: true,
        institutionBadge: false,
      },
      // Should NEVER survive allow-list parse:
      phone: '9876543210',
      email: 'rahul@example.com',
      dob: '1998-05-14',
      gender: 'Male',
      aadhaarLastFour: '7890',
      apaarId: 'APAAR-999',
      pincode: '452001',
      address: '42 Secret Lane',
    };

    const parsed = publicSeekerPortfolioSchema.parse(payloadWithLeaks) as Record<string, unknown>;
    expect(parsed['phone']).toBeUndefined();
    expect(parsed['email']).toBeUndefined();
    expect(parsed['dob']).toBeUndefined();
    expect(parsed['gender']).toBeUndefined();
    expect(parsed['aadhaarLastFour']).toBeUndefined();
    expect(parsed['apaarId']).toBeUndefined();
    expect(parsed['pincode']).toBeUndefined();
    expect(parsed['address']).toBeUndefined();
  });
});
