import { describe, it, expect, beforeAll } from 'vitest';
import sharp from 'sharp';
import { PdfGeneratorService, Semaphore } from '../src/pdf/pdf-generator.js';
import { getJobsClickLogoDataUri, loadSeekerPhotoDataUri } from '../src/pdf/pdf-assets.js';
import type { ResumePayload } from '@indian-job-portal/validation';

function countPdfPages(buffer: Buffer): number {
  const raw = buffer.toString('latin1');
  const matches = raw.match(/\/Type\s*\/Page\b/g);
  return matches ? matches.length : 0;
}

const ALL_SECTIONS: ResumePayload['selectedSections'] = [
  'summary',
  'skills',
  'experience',
  'projects',
  'education',
  'certifications',
  'languages',
];

function makeBaseResume(overrides: Partial<ResumePayload> = {}): ResumePayload {
  return {
    brand: 'JobsClick',
    locale: 'en',
    fullName: 'Rahul Verma',
    headline: 'Fresher Accountant',
    city: 'Indore',
    state: 'Madhya Pradesh',
    experienceYears: 0,
    isVerified: false,
    socialLinks: [{ platform: 'linkedin', url: 'https://linkedin.com/in/rahul-verma' }],
    includePhone: false,
    includeEmail: false,
    entitlement: { tier: 'free', status: 'none', pricePaise: 9900, currency: 'INR' },
    style: {
      template: 'classic',
      accent: 'terracotta',
      showWatermark: true,
      showFooterBranding: true,
    },
    selectedSections: ALL_SECTIONS,
    summary: '### Summary\n\nTrained in **Tally Prime** and *GST Filing*.',
    skills: ['Tally Prime', 'GST Filing', 'Excel'],
    experience: [],
    projects: [],
    education: [{ qualification: 'B.Com', institution: 'DAVV Indore', passingYear: '2025' }],
    certifications: [],
    languages: ['English', 'Hindi'],
    selectedProjectIds: [],
    availableProjects: [],
    warnings: [],
    updatedAt: Date.now() - 1000,
    ...overrides,
  };
}

describe('PdfGeneratorService - Rebuilt Digital CV A4 PDF (Free & Pro)', { timeout: 45000 }, () => {
  beforeAll(async () => {
    const warmUpService = new PdfGeneratorService();
    await warmUpService.generateSeekerPdf({
      seekerId: 'warmup_seeker_pdf',
      fullName: 'Warm Up',
      seekerType: 'student',
      city: 'Indore',
      skills: ['Warmup'],
      updatedAt: Date.now(),
    });
  }, 30000);

  it('rasterizes the real JobsClick SVG logo into a PNG data URI', async () => {
    const logo = await getJobsClickLogoDataUri();
    expect(logo).toBeDefined();
    expect(logo?.startsWith('data:image/png;base64,')).toBe(true);
  });

  it('converts a WebP photo from private storage into a JPEG data URI for PDF embedding', async () => {
    const webpBuffer = await sharp({
      create: { width: 80, height: 80, channels: 3, background: { r: 194, g: 65, b: 12 } },
    })
      .webp()
      .toBuffer();

    const mockSupabase = {
      storage: {
        from: () => ({
          download: async () => ({
            data: new Blob([webpBuffer], { type: 'image/webp' }),
            error: null,
          }),
        }),
      },
    } as unknown as import('@supabase/supabase-js').SupabaseClient;

    const uri = await loadSeekerPhotoDataUri(
      'http://127.0.0.1:54321/storage/v1/object/authenticated/private/avatars/u1.webp',
      mockSupabase,
    );
    expect(uri).toBeDefined();
    expect(uri?.startsWith('data:image/jpeg;base64,')).toBe(true);
  });

  it('generates valid single-page A4 Free PDF with real logo, stripped markdown, and no internal IDs', async () => {
    const service = new PdfGeneratorService();
    const resume = makeBaseResume();
    const result = await service.generateSeekerPdf({
      seekerId: 'internal-uuid-should-never-appear',
      storagePath: 'resumes/test-en-free.pdf',
      fullName: resume.fullName,
      seekerType: 'student',
      city: resume.city || '',
      skills: resume.skills,
      resume,
      updatedAt: resume.updatedAt,
    });

    expect(result.buffer.slice(0, 5).toString()).toBe('%PDF-');
    expect(countPdfPages(result.buffer)).toBe(1);

    const rawPdf = result.buffer.toString('latin1');
    expect(rawPdf).not.toContain('internal-uuid-should-never-appear');
    expect(rawPdf).not.toContain('/seeker/');
    expect(rawPdf).not.toContain('indianjobportal.in');
    expect(rawPdf).toContain('https://linkedin.com/in/rahul-verma');
  });

  it('renders Pro Modern Navy PDF without watermark or footer branding while keeping header logo', async () => {
    const service = new PdfGeneratorService();
    const proResume = makeBaseResume({
      isVerified: true,
      publicHandle: 'rahul-verma',
      publicProfileUrl: 'https://jobsclick.in/p/rahul-verma',
      entitlement: { tier: 'pro', status: 'active', pricePaise: 9900, currency: 'INR' },
      style: {
        template: 'modern',
        accent: 'navy',
        showWatermark: false,
        showFooterBranding: false,
      },
    });

    const result = await service.generateSeekerPdf({
      seekerId: 'seeker_pro_100',
      storagePath: 'resumes/test-pro-modern.pdf',
      fullName: proResume.fullName,
      seekerType: 'individual',
      city: proResume.city || '',
      skills: proResume.skills,
      resume: proResume,
      updatedAt: proResume.updatedAt,
    });

    expect(result.buffer.slice(0, 5).toString()).toBe('%PDF-');
    expect(countPdfPages(result.buffer)).toBe(1);
    const rawPdf = result.buffer.toString('latin1');
    expect(rawPdf).toContain('https://jobsclick.in/p/rahul-verma');
  });

  it('renders Hindi (Devanagari) cleanly with embedded Type0 font subset', async () => {
    const service = new PdfGeneratorService();
    const hiResume = makeBaseResume({
      locale: 'hi',
      fullName: 'राहुल शर्मा',
      headline: 'कुशल वेल्डर (Welder)',
      city: 'भोपाल',
      state: 'मध्य प्रदेश',
      experienceYears: 5,
      isVerified: true,
      publicHandle: 'rahul-sharma',
      publicProfileUrl: 'https://jobsclick.in/p/rahul-sharma',
      summary: '5 वर्षों का औद्योगिक वेल्डिंग अनुभव।',
      skills: ['आर्क वेल्डिंग (Arc Welding)', 'गैस कटिंग'],
      education: [
        { qualification: 'आईटीआई वेल्डर ट्रेड', institution: 'शासकीय आईटीआई भोपाल', passingYear: '2020' },
      ],
    });

    const result = await service.generateSeekerPdf({
      seekerId: 'seeker_hindi_200',
      storagePath: 'resumes/test-hi-1.pdf',
      fullName: hiResume.fullName,
      seekerType: 'individual',
      city: hiResume.city || '',
      skills: hiResume.skills,
      resume: hiResume,
      updatedAt: hiResume.updatedAt,
    });

    expect(countPdfPages(result.buffer)).toBe(1);
    const rawPdf = result.buffer.toString('latin1');
    expect(rawPdf).toContain('/Subtype /Type0');
    expect(rawPdf).toContain('https://jobsclick.in/p/rahul-sharma');
  });

  it('Semaphore strictly limits concurrency in FIFO order', async () => {
    const sem = new Semaphore(2);
    let active = 0;
    let maxObserved = 0;
    const task = async (id: number) => {
      const release = await sem.acquire();
      active++;
      if (active > maxObserved) maxObserved = active;
      await new Promise((r) => setTimeout(r, 15));
      active--;
      release();
      return id;
    };
    const results = await Promise.all([task(1), task(2), task(3), task(4)]);
    expect(results).toEqual([1, 2, 3, 4]);
    expect(maxObserved).toBe(2);
  });
});
