import { expect, it, vi } from 'vitest';
import type { JobSeekerProfileRow } from '@indian-job-portal/database';
import { jobSeekerProfileSchema } from '@indian-job-portal/validation';
import { ProfilesService } from '../src/profiles/profiles.service';
import { ProfileRepository } from '../src/database/repositories/profile.repository';
import { PersistentDatabaseStore } from '../src/database/supabase.provider';

it('JS-02 saves directly to Supabase outside test mode and propagates write failures', async () => {
  const local = vi.spyOn(PersistentDatabaseStore.getInstance(), 'setRow')
    .mockImplementation(() => { throw new Error('Local store forbidden in staging'); });
  try {
    const upsert = vi.fn().mockResolvedValueOnce({ error: null })
      .mockResolvedValueOnce({ error: { message: 'private database detail' } });
    const from = vi.fn(() => ({ upsert }));
    const repo = new ProfileRepository(
      { from } as unknown as ConstructorParameters<typeof ProfileRepository>[0], false,
    );
    const row = { id: 'profile', public_slug: 'abc123456789' } as JobSeekerProfileRow;
    await expect(repo.saveSeekerProfile(row)).resolves.toEqual(row);
    expect(from).toHaveBeenCalledWith('job_seeker_profiles');
    expect(upsert).toHaveBeenCalledWith(row);
    await expect(repo.saveSeekerProfile(row)).rejects.toThrow(/^DATABASE_ERROR$/);
    expect(local).not.toHaveBeenCalled();
  } finally {
    local.mockRestore();
  }
});

it('JS-02 creates a UUID and reloads optional demographics for the owner', async () => {
  let saved: JobSeekerProfileRow | null = null;
  const profileRepo = {
    findSeekerProfileByUserId: vi.fn(async () => saved),
    saveSeekerProfile: vi.fn(async (row: JobSeekerProfileRow) => { saved = row; return row; }),
  };
  const users = { findById: vi.fn(async () => ({ phone: null })) };
  const service = new ProfilesService(
    profileRepo as unknown as ConstructorParameters<typeof ProfilesService>[0],
    users as unknown as ConstructorParameters<typeof ProfilesService>[1],
    {} as ConstructorParameters<typeof ProfilesService>[2],
  );
  const input = jobSeekerProfileSchema.parse({
    fullName: 'Test Candidate', city: 'Ujjain', gender: 'Other', dob: '2000-01-02',
  });
  const first = await service.updateSeekerProfileMe('owner', input);
  expect(first.id).toMatch(/^[a-f0-9-]{36}$/);
  expect(await service.getSeekerProfileMe('owner')).toMatchObject({
    id: first.id, gender: input.gender, dob: input.dob, experienceYears: 0,
  });
});
