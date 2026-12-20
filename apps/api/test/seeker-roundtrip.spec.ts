import { expect, it, vi } from 'vitest';
import type { JobSeekerProfileRow } from '@indian-job-portal/database';
import { jobSeekerProfileSchema } from '@indian-job-portal/validation';
import { ProfilesService } from '../src/profiles/profiles.service';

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
