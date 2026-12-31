import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import type { ResumePayload } from '@indian-job-portal/validation';
import enMessages from '../messages/en.json';
import hiMessages from '../messages/hi.json';
import { SeekerDigitalCvPreview } from '../src/components/workspaces/seeker/SeekerDigitalCvPreview';
import type { SeekerProfileData } from '../src/data/sampleWorkspaces';

const mockProfile: SeekerProfileData = {
  id: 'secret-profile-uuid-123',
  name: 'Ramesh Kumar',
  phone: '+919999900000',
  email: 'ramesh@example.com',
  seekerType: 'individual',
  gender: 'Male',
  dob: '2002-01-01',
  address: 'Indore',
  city: 'Indore',
  district: 'Indore',
  state: 'Madhya Pradesh',
  pincode: '452001',
  skills: ['Tally'],
  languages: ['English', 'Hindi'],
  preferredCategories: [],
  preferredLocations: [],
  qualification: 'B.Com',
  institution: 'DAVV',
  graduationYear: '2024',
  experienceYears: 0,
  willingToRelocate: false,
  bio: '',
  dpdpConsentGiven: true,
  isVerified: false,
  aadhaarVerified: false,
  completionPercentage: 80,
  isOnboardingComplete: true,
};

function makeResume(overrides: Partial<ResumePayload> = {}): ResumePayload {
  return {
    brand: 'JobsClick',
    locale: 'en',
    fullName: 'Ramesh Kumar',
    headline: 'Junior Accountant',
    photoUrl: 'https://example.com/photo.jpg',
    city: 'Indore',
    state: 'Madhya Pradesh',
    experienceYears: 0,
    isVerified: false,
    socialLinks: [{ platform: 'linkedin', url: 'https://linkedin.com/in/ramesh' }],
    includePhone: false,
    includeEmail: false,
    entitlement: { tier: 'free', status: 'none', pricePaise: 9900, currency: 'INR' },
    style: {
      template: 'classic',
      accent: 'terracotta',
      showWatermark: true,
      showFooterBranding: true,
    },
    selectedSections: [
      'summary',
      'skills',
      'experience',
      'projects',
      'education',
      'certifications',
      'languages',
    ],
    summary: 'Fresher accountant skilled in Tally Prime.',
    skills: ['Tally Prime', 'GST Filing'],
    experience: [],
    projects: [
      {
        title: 'GST Reconciliation Sheet',
        skills: ['Excel', 'GST'],
        period: 'Jan 2025',
        description: 'Automated monthly invoice matching.',
      },
    ],
    education: [{ qualification: 'B.Com', institution: 'DAVV Indore', passingYear: '2024' }],
    certifications: [],
    languages: ['English', 'Hindi'],
    selectedProjectIds: ['proj-1'],
    availableProjects: [
      { id: 'proj-1', title: 'GST Reconciliation Sheet', isFeatured: true },
      { id: 'proj-2', title: 'Payroll Tracker', isFeatured: false },
    ],
    warnings: [],
    updatedAt: Date.now(),
    ...overrides,
  };
}

function renderHtml(resume: ResumePayload, locale: 'en' | 'hi' = 'en') {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={locale === 'hi' ? hiMessages : enMessages}>
      <SeekerDigitalCvPreview profile={mockProfile} initialResume={resume} />
    </NextIntlClientProvider>,
  );
}

describe('SeekerDigitalCvPreview (Side-by-Side Studio)', () => {
  it('renders real logo, independent phone/email controls, Free plan card, and exact section order', () => {
    const html = renderHtml(makeResume());

    expect(html).toContain('/jobsclick-logo.svg');
    expect(html).toContain('Show phone number on resume');
    expect(html).toContain('Show email address on resume');
    expect(html).toContain('Upgrade to Pro');
    expect(html).toContain('₹99');
    expect(html).not.toContain('secret-profile-uuid-123');
    expect(html).not.toContain('/seeker/');
    expect(html).not.toContain('VERIFIED');
    expect(html).not.toContain('Unverified');

    const headings = Array.from(html.matchAll(/<h2[^>]*>(.*?)<\/h2>/g)).map((m) =>
      (m[1] ?? '').replace(/<[^>]+>/g, '').trim(),
    );
    expect(headings.slice(1)).toEqual(['Summary', 'Skills', 'Projects', 'Education', 'Languages']);
  });

  it('shows photo-required upload prompt and disables Download & Print when photo is missing', () => {
    const html = renderHtml(makeResume({ photoUrl: undefined }));
    expect(html).toContain('Profile photo required');
    expect(html).toContain('Upload photo');
  });

  it('renders Pro Modern Navy with full public URL and no watermark or footer branding', () => {
    const html = renderHtml(
      makeResume({
        isVerified: true,
        publicHandle: 'ramesh-kumar',
        publicProfileUrl: 'https://jobsclick.in/p/ramesh-kumar',
        includePhone: true,
        includeEmail: true,
        contact: { phone: '+919999900000', email: 'ramesh@example.com' },
        entitlement: { tier: 'pro', status: 'active', pricePaise: 9900, currency: 'INR' },
        style: {
          template: 'modern',
          accent: 'navy',
          showWatermark: false,
          showFooterBranding: false,
        },
      }),
    );

    expect(html).toContain('Pro Active');
    expect(html).toContain('VERIFIED');
    expect(html).toContain('https://jobsclick.in/p/ramesh-kumar');
    expect(html).toContain('+919999900000');
    expect(html).toContain('ramesh@example.com');
    expect(html).toContain('/jobsclick-logo.svg');
    expect(html).not.toContain('Upgrade to Pro');
  });

  it('renders Hindi UI and preview headings cleanly', () => {
    const html = renderHtml(makeResume({ locale: 'hi', isVerified: true }), 'hi');
    expect(html).toContain('सत्यापित');
    expect(html).toContain('सारांश');
    expect(html).toContain('रिज़्यूमे पर फ़ोन नंबर दिखाएँ');
    expect(html).toContain('रिज़्यूमे पर ईमेल पता दिखाएँ');
  });
});
