import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import {
  createFeaturedProjectSchema,
  profileVisibilityUpdateSchema,
} from '@indian-job-portal/validation';
import type { PersistentDatabaseStore } from '../src/database/supabase.provider.js';
import { ProfileRepository } from '../src/database/repositories/profile.repository.js';
import { ProfilesService } from '../src/profiles/profiles.service.js';

function makeFixture() {
  const userId = randomUUID();
  const profileId = randomUUID();
  const publicSlug = `pub-${profileId.slice(0, 8)}`;
  const handle = `rohan-${profileId.slice(0, 8)}`;
  const repo = new ProfileRepository(null as never, true);
  const store = (repo as unknown as { persistentStore: PersistentDatabaseStore }).persistentStore;

  store.setRow('job_seeker_profiles', profileId, {
    id: profileId,
    user_id: userId,
    public_slug: publicSlug,
    full_name: 'Rohan Kulkarni',
    handle: null,
    dob: '1998-05-12',
    city: 'Pune',
    state: 'Maharashtra',
    seeker_type: 'individual',
    visibility: 'private',
    indexable: false,
    availability: 'open',
    skills: ['TypeScript', 'PostgreSQL'],
    preferred_categories: [],
    experiences: [],
    educations: [],
    certifications: [],
    public_sections: {
      showcase: false,
      projects: false,
      skills: true,
      experience: true,
      education: true,
      certifications: true,
      social: true,
      institutionBadge: false,
    },
    published_at: null,
    dpdp_consent_given: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });

  const userRepo = {
    findById: vi.fn(async (id: string) =>
      id === userId ? { id: userId, phone: '9999999999', email: 'rohan@example.com' } : null,
    ),
  };

  const fakeSupabase = {
    storage: {
      from: vi.fn(() => ({
        createSignedUrl: vi.fn(async () => ({ data: null, error: null })),
        getPublicUrl: vi.fn((p: string) => ({ data: { publicUrl: `https://cdn.local/${p}` } })),
      })),
    },
  };

  const service = new ProfilesService(
    repo,
    userRepo as never,
    null as never,
    null as never,
    fakeSupabase as never,
    null as never,
  );

  return { userId, profileId, publicSlug, handle, service };
}

describe('Step 1: One working public portfolio', () => {
  it('returns visibility, handle, indexable (default off), availability, and publicSections from getSeekerProfileMe', async () => {
    const { userId, service } = makeFixture();

    const me = await service.getSeekerProfileMe(userId);

    expect(me.visibility).toBe('private');
    expect(me.handle).toBeNull();
    expect(me.indexable).toBe(false);
    expect(me.availability).toBe('open');
    expect(me.publicSections?.projects).toBe(false);
  });

  it('persists availability across getSeekerProfileMe reloads', async () => {
    const { userId, service } = makeFixture();

    await service.updateSeekerVisibility(
      userId,
      profileVisibilityUpdateSchema.parse({
        visibility: 'private',
        indexable: false,
        availability: 'freelance',
      }),
    );

    const reloaded = await service.getSeekerProfileMe(userId);
    expect(reloaded.availability).toBe('freelance');
    expect(reloaded.visibility).toBe('private');
  });

  it('publish project -> open /p/[handle] logged out -> shows project; switch to private -> 404', async () => {
    const { userId, publicSlug, handle, service } = makeFixture();

    // 1. Publish a public project while profile is still private
    await service.createSeekerProject(
      userId,
      createFeaturedProjectSchema.parse({
        id: randomUUID(),
        title: 'Inventory Sync Engine',
        summary: 'Automated warehouse stock reconciliation API.',
        projectType: 'work',
        visibility: 'public',
        isFeatured: true,
      }),
    );

    // 2. While private, both /profile/[slug] lookup and /p/[handle] return 404
    await expect(service.getSeekerProfilePublic(publicSlug)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(
      service.getPublicPortfolioByHandle(handle, { kind: 'public' }),
    ).rejects.toBeInstanceOf(NotFoundException);

    // 3. User switches profile to public with handle and enables Featured Projects
    await service.updateSeekerVisibility(
      userId,
      profileVisibilityUpdateSchema.parse({
        handle,
        visibility: 'public',
        indexable: false,
        availability: 'open',
        publicSections: { projects: true },
      }),
    );

    // 4. Legacy /profile/[slug] lookup now exposes handle for redirect
    const publicBySlug = await service.getSeekerProfilePublic(publicSlug);
    expect(publicBySlug.handle).toBe(handle);

    // 5. Opening /p/[handle] logged out shows the published project
    const portfolio = await service.getPublicPortfolioByHandle(handle, { kind: 'public' });
    expect(portfolio.handle).toBe(handle);
    expect(portfolio.indexable).toBe(false);
    expect(portfolio.portfolioItems.map((p) => p.title)).toContain('Inventory Sync Engine');

    // 6. Switch profile back to private -> both endpoints return 404
    await service.updateSeekerVisibility(
      userId,
      profileVisibilityUpdateSchema.parse({
        handle,
        visibility: 'private',
        indexable: false,
        availability: 'open',
      }),
    );

    await expect(service.getSeekerProfilePublic(publicSlug)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(
      service.getPublicPortfolioByHandle(handle, { kind: 'public' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
