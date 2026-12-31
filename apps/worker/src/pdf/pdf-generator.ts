import { Font, renderToBuffer } from '@react-pdf/renderer';
import path from 'path';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ResumePayload } from '@indian-job-portal/validation';
import {
  PDF_FONT_DEVANAGARI,
  ProfilePdfTemplate,
  EducationEntry,
  ExperienceEntry,
  resumePayloadToPdfProps,
} from './templates/ProfilePdfTemplate.js';
import { getJobsClickLogoDataUri, loadSeekerPhotoDataUri } from './pdf-assets.js';

export interface SeekerPdfData {
  seekerId: string;
  fullName: string;
  seekerType: string;
  city: string;
  state?: string;
  skills: string[];
  summary?: string;
  education?: EducationEntry[];
  experience?: ExperienceEntry[];
  verificationUrl?: string;
  storagePath?: string;
  resume?: ResumePayload;
  photoDataUri?: string;
  updatedAt: number;
}

let fontsRegistered = false;

export function ensureDevanagariFontsRegistered(): void {
  if (fontsRegistered) return;
  try {
    const fontPkg = path.dirname(require.resolve('@fontsource/noto-sans-devanagari/package.json'));
    const devaRegular = path.join(
      fontPkg,
      'files',
      'noto-sans-devanagari-devanagari-400-normal.woff',
    );
    const devaBold = path.join(
      fontPkg,
      'files',
      'noto-sans-devanagari-devanagari-700-normal.woff',
    );

    Font.register({
      family: PDF_FONT_DEVANAGARI,
      fonts: [
        { src: devaRegular, fontWeight: 400 },
        { src: devaBold, fontWeight: 700 },
      ],
    });
    fontsRegistered = true;
  } catch (err) {
    console.warn('[PdfGeneratorService] Warning: Could not register local Noto Sans Devanagari fonts:', err);
  }
}

export class Semaphore {
  private current: number = 0;
  private queue: Array<() => void> = [];

  constructor(public readonly max: number) {}

  async acquire(): Promise<() => void> {
    if (this.current < this.max) {
      this.current++;
      let released = false;
      return () => {
        if (!released) {
          released = true;
          this.release();
        }
      };
    }

    return new Promise<() => void>((resolve) => {
      this.queue.push(() => {
        this.current++;
        let released = false;
        resolve(() => {
          if (!released) {
            released = true;
            this.release();
          }
        });
      });
    });
  }

  private release(): void {
    this.current--;
    const next = this.queue.shift();
    if (next) {
      next();
    }
  }

  get active(): number {
    return this.current;
  }

  get waiting(): number {
    return this.queue.length;
  }
}

export class PdfGeneratorService {
  private cache = new Map<string, { buffer: Buffer; cachedAt: number }>();
  private readonly semaphore: Semaphore;

  constructor(
    maxConcurrency = 10,
    private readonly supabase?: SupabaseClient | null,
  ) {
    this.semaphore = new Semaphore(maxConcurrency);
    ensureDevanagariFontsRegistered();
  }

  get activeConcurrency(): number {
    return this.semaphore.active;
  }

  get waitingConcurrency(): number {
    return this.semaphore.waiting;
  }

  async generateSeekerPdf(
    data: SeekerPdfData,
    storageOverride?: SupabaseClient | null,
  ): Promise<{ buffer: Buffer; fromCache: boolean; generationTimeMs: number }> {
    const startTime = Date.now();
    const cacheKey = data.storagePath || data.seekerId;

    const cached = this.cache.get(cacheKey);
    if (cached && cached.cachedAt >= data.updatedAt) {
      return {
        buffer: cached.buffer,
        fromCache: true,
        generationTimeMs: Date.now() - startTime,
      };
    }

    const release = await this.semaphore.acquire();

    try {
      ensureDevanagariFontsRegistered();

      const logoDataUri = await getJobsClickLogoDataUri();
      const photoDataUri =
        data.photoDataUri ??
        (data.resume?.photoUrl
          ? await loadSeekerPhotoDataUri(data.resume.photoUrl, storageOverride ?? this.supabase)
          : undefined);

      const props = data.resume
        ? resumePayloadToPdfProps(data.resume, { logoDataUri, photoDataUri })
        : {
            brand: 'JobsClick' as const,
            locale: 'en' as const,
            logoDataUri,
            photoDataUri,
            fullName: data.fullName,
            city: data.city,
            state: data.state,
            skills: data.skills || [],
            summary: data.summary,
            education: data.education,
            experience: data.experience,
            isVerified: false,
            template: 'classic' as const,
            accent: 'terracotta' as const,
            showWatermark: true,
            showFooterBranding: true,
          };

      const docElement = ProfilePdfTemplate(props);
      const buffer = await renderToBuffer(docElement);

      this.cache.set(cacheKey, {
        buffer,
        cachedAt: Date.now(),
      });

      return {
        buffer,
        fromCache: false,
        generationTimeMs: Date.now() - startTime,
      };
    } finally {
      release();
    }
  }

  clearCache(cacheKey?: string): void {
    if (cacheKey) {
      this.cache.delete(cacheKey);
      for (const key of this.cache.keys()) {
        if (key.startsWith(`resumes/${cacheKey}-`)) {
          this.cache.delete(key);
        }
      }
    } else {
      this.cache.clear();
    }
  }

  getCached(cacheKey: string): Buffer | null {
    const item = this.cache.get(cacheKey);
    return item ? item.buffer : null;
  }
}
