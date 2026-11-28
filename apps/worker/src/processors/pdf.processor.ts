import { Job } from 'bullmq';
import { PdfGeneratorService, SeekerPdfData } from '../pdf/pdf-generator.js';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { isStrictEnv, isTestEnv } from '@indian-job-portal/validation';

export interface PdfJobData extends SeekerPdfData {
  shouldSimulateFailure?: boolean;
}

export interface PdfJobResult {
  seekerId: string;
  bufferLength: number;
  fromCache: boolean;
  generationTimeMs: number;
  storagePath?: string;
  status: 'completed' | 'failed' | 'skipped';
}

export class PdfProcessor {
  private pdfService: PdfGeneratorService;
  private supabase: SupabaseClient | null = null;

  constructor(storage?: SupabaseClient | null) {
    this.pdfService = new PdfGeneratorService();
    const supabaseUrl = process.env['SUPABASE_URL'];
    const supabaseKey = process.env['SUPABASE_SERVICE_ROLE_KEY'];
    if (storage !== undefined) {
      this.supabase = storage;
    } else if (!isTestEnv() && supabaseUrl && supabaseKey && supabaseKey !== 'dummy-service-role-key') {
      this.supabase = createClient(supabaseUrl, supabaseKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
    }
  }

  /** True when the seeker's account was erased (DPDP): its resume PDF must never be (re)created. */
  private async isOwnerErased(seekerId: string): Promise<boolean> {
    if (!this.supabase) return false;
    const { data: profile, error: profileError } = await this.supabase
      .from('job_seeker_profiles')
      .select('user_id')
      .eq('id', seekerId)
      .maybeSingle();
    if (profileError) throw new Error('Resume PDF owner lookup failed');
    const userId = (profile as { user_id?: string } | null)?.user_id;
    if (!userId) return false;
    const { data: user, error: userError } = await this.supabase
      .from('users')
      .select('status')
      .eq('id', userId)
      .maybeSingle();
    if (userError) throw new Error('Resume PDF owner lookup failed');
    return (user as { status?: string } | null)?.status === 'disabled';
  }

  private skipped(seekerId: string): PdfJobResult {
    return { seekerId, bufferLength: 0, fromCache: false, generationTimeMs: 0, status: 'skipped' };
  }

  async process(job: Job<PdfJobData>): Promise<PdfJobResult> {
    const data = job.data;
    if (!this.supabase && isStrictEnv()) throw new Error('Resume PDF storage is unavailable');

    // Retry test simulation: fail until attempt 3 if requested
    if (data.shouldSimulateFailure && job.attemptsMade < 2) {
      throw new Error(`Simulated transient PDF rendering error for retry check (attempt ${job.attemptsMade + 1})`);
    }

    if (await this.isOwnerErased(data.seekerId)) return this.skipped(data.seekerId);

    const { buffer, fromCache, generationTimeMs } = await this.pdfService.generateSeekerPdf({
      seekerId: data.seekerId,
      fullName: data.fullName,
      seekerType: data.seekerType,
      city: data.city,
      state: data.state,
      skills: data.skills || [],
      summary: data.summary,
      education: data.education,
      experience: data.experience,
      verificationUrl: data.verificationUrl,
      updatedAt: data.updatedAt || Date.now(),
    });

    let storagePath: string | undefined;
    if (this.supabase) {
      storagePath = `resumes/${data.seekerId}.pdf`;
      const { error: uploadError } = await this.supabase.storage
        .from('private')
        .upload(storagePath, buffer, {
          contentType: 'application/pdf',
          upsert: true,
        });

      if (uploadError) {
        throw new Error('Resume PDF storage upload failed');
      }

      // The account may have been erased while the PDF was rendering; never leave the object behind.
      if (await this.isOwnerErased(data.seekerId)) {
        const { error: removeError } = await this.supabase.storage.from('private').remove([storagePath]);
        if (removeError) throw new Error('Resume PDF erasure cleanup failed');
        this.pdfService.clearCache(data.seekerId);
        return this.skipped(data.seekerId);
      }
    }

    if (typeof job.updateProgress === 'function') {
      await job.updateProgress(100);
    }

    return {
      seekerId: data.seekerId,
      bufferLength: buffer.length,
      fromCache,
      generationTimeMs,
      storagePath,
      status: 'completed',
    };
  }
}

export const pdfProcessor = new PdfProcessor();
export const pdfGeneratorProcessor = (job: Job<PdfJobData>) => pdfProcessor.process(job);
