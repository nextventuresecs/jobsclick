import { describe, it, expect, vi } from 'vitest';
import type { Job } from 'bullmq';
import type { SupabaseClient } from '@supabase/supabase-js';
import { PdfProcessor, type PdfJobData } from '../src/processors/pdf.processor.js';

function fakeStorageDb(statuses: string[]) {
  const upload = vi.fn().mockResolvedValue({ error: null });
  const remove = vi.fn().mockResolvedValue({ error: null });
  const userLookups = [...statuses];
  const db = {
    from: (table: string) => {
      const chain = {
        select: () => chain,
        eq: () => chain,
        maybeSingle: async () =>
          table === 'job_seeker_profiles'
            ? { data: { user_id: 'u1' }, error: null }
            : { data: { status: userLookups.length > 1 ? userLookups.shift() : userLookups[0] }, error: null },
      };
      return chain;
    },
    storage: { from: () => ({ upload, remove }) },
  } as unknown as SupabaseClient;
  return { db, upload, remove };
}

const job = (seekerId: string) =>
  ({
    data: { seekerId, fullName: 'Erased User', seekerType: 'student', city: 'Indore', skills: [], updatedAt: Date.now() },
    attemptsMade: 0,
  }) as unknown as Job<PdfJobData>;

describe('R1 resume PDF is never re-created for an erased account', { timeout: 45000 }, () => {
  it('skips generation and upload when the owning user is disabled', async () => {
    const { db, upload, remove } = fakeStorageDb(['disabled']);
    const result = await new PdfProcessor(db).process(job('seeker-erased-1'));

    expect(result.status).toBe('skipped');
    expect(result.storagePath).toBeUndefined();
    expect(upload).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it('removes the object when the account is erased while the PDF renders', async () => {
    const { db, upload, remove } = fakeStorageDb(['active', 'disabled']);
    const result = await new PdfProcessor(db).process(job('seeker-erased-2'));

    expect(result.status).toBe('skipped');
    expect(upload).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith(['resumes/seeker-erased-2.pdf']);
  });

  it('still uploads for an active account', async () => {
    const { db, upload, remove } = fakeStorageDb(['active']);
    const result = await new PdfProcessor(db).process(job('seeker-active-3'));

    expect(result.status).toBe('completed');
    expect(upload).toHaveBeenCalledTimes(1);
    expect(remove).not.toHaveBeenCalled();
  });
});
