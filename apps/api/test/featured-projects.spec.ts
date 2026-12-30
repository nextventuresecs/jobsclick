import { randomUUID } from 'node:crypto';
import { describe, expect, it, beforeEach } from 'vitest';
import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { vi } from 'vitest';
import {
  buildProjectSlug,
  canViewSeekerProject,
  createFeaturedProjectSchema,
  isOwnedProjectMediaPath,
  profileVisibilityUpdateSchema,
  publicSectionsSchema,
  updateFeaturedProjectSchema,
} from '@indian-job-portal/validation';
import type { PersistentDatabaseStore } from '../src/database/supabase.provider.js';
import {
  ProfileRepository,
  type SeekerPortfolioItemRow,
} from '../src/database/repositories/profile.repository.js';
import { ProfilesService } from '../src/profiles/profiles.service.js';

function makeService() {
  const userA = randomUUID();
  const userB = randomUUID();
  const profileA = randomUUID();
  const handle = `asha-${profileA.slice(0, 8)}`;
  const repo = new ProfileRepository(null as never, true);
  const store = (repo as unknown as { persistentStore: PersistentDatabaseStore }).persistentStore;
  // Seed a public seeker profile with projects section enabled
  store.setRow('job_seeker_profiles', profileA, {
    id: profileA,
    user_id: userA,
    full_name: 'Asha Verma',
    handle,
    city: 'Pune',
    state: 'Maharashtra',
    visibility: 'public',
    indexable: false,
    availability: 'open',
    skills: ['React'],
    experiences: [],
    educations: [],
    certifications: [],
    public_sections: {
      showcase: true,
      projects: true,
      skills: true,
      experience: true,
      education: true,
      certifications: true,
      social: true,
      institutionBadge: false,
    },
  });
  const createSignedUrl = vi.fn(async (path: string) => ({
    data: { signedUrl: `https://signed.local/${encodeURIComponent(path)}?exp=300` },
    error: null,
  }));
  const fakeSupabase = {
    storage: { from: vi.fn(() => ({ createSignedUrl })) },
  };
  const service = new ProfilesService(
    repo,
    null as never,
    null as never,
    null as never,
    fakeSupabase as never,
    null as never,
  );
  return { userA, userB, profileA, handle, store, repo, service, createSignedUrl };
}

describe('Phase 1 Featured Projects — validation & API', () => {
  let ctx: ReturnType<typeof makeService>;

  beforeEach(() => {
    ctx = makeService();
  });

  it('validates media ownership strictly against caller prefix', () => {
    expect(isOwnedProjectMediaPath(ctx.userA, `seekers/${ctx.userA}/projects/cover.png`)).toBe(true);
    expect(isOwnedProjectMediaPath(ctx.userA, `seekers/${ctx.userB}/projects/cover.png`)).toBe(false);
    expect(isOwnedProjectMediaPath(ctx.userA, `seekers/${ctx.userA}/projects/../secret.png`)).toBe(false);
    expect(isOwnedProjectMediaPath(ctx.userA, 'https://evil.example/cover.png')).toBe(false);
  });

  it('rejects attaching another user file in coverPath or mediaUrls with 403', async () => {
    await expect(
      ctx.service.createSeekerProject(
        ctx.userA,
        createFeaturedProjectSchema.parse({
          id: `${ctx.profileA}-bad-cover`,
          title: 'Stolen Cover',
          summary: 'Trying another folder',
          projectType: 'personal',
          coverPath: `seekers/${ctx.userB}/projects/cover.png`,
        }),
      ),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      ctx.service.createSeekerProject(
        ctx.userA,
        createFeaturedProjectSchema.parse({
          id: `${ctx.profileA}-bad-gallery`,
          title: 'Stolen Gallery',
          summary: 'Trying another folder',
          projectType: 'personal',
          mediaUrls: [`seekers/${ctx.userB}/projects/img1.png`],
        }),
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('enforces max 3 featured projects atomically under parallel requests', async () => {
    const attempts = Array.from({ length: 5 }, (_, idx) =>
      ctx.service.createSeekerProject(
        ctx.userA,
        createFeaturedProjectSchema.parse({
          id: `${ctx.profileA}-feat-${idx}`,
          title: `Featured Project ${idx}`,
          summary: `Summary ${idx}`,
          projectType: 'work',
          isFeatured: true,
          visibility: 'public',
          coverPath: `seekers/${ctx.userA}/projects/cover-${idx}.png`,
        }),
      ),
    );

    const results = await Promise.allSettled(attempts);
    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    expect(fulfilled).toHaveLength(3);
    expect(rejected).toHaveLength(2);
    for (const r of rejected) {
      expect((r as PromiseRejectedResult).reason).toBeInstanceOf(ConflictException);
    }
  });

  it('soft-deletes and restores as unfeatured when 3 other projects are already featured', async () => {
    const p1Id = `${ctx.profileA}-restore-1`;
    const p2Id = `${ctx.profileA}-restore-2`;
    const p3Id = `${ctx.profileA}-restore-3`;
    const p4Id = `${ctx.profileA}-restore-4`;

    const p1 = await ctx.service.createSeekerProject(
      ctx.userA,
      createFeaturedProjectSchema.parse({
        id: p1Id,
        title: 'First Featured',
        summary: 'Summary 1',
        projectType: 'personal',
        isFeatured: true,
        visibility: 'public',
      }),
    );
    const originalSlug = p1.slug;

    for (const id of [p2Id, p3Id]) {
      await ctx.service.createSeekerProject(
        ctx.userA,
        createFeaturedProjectSchema.parse({
          id,
          title: `Project ${id}`,
          summary: 'Summary',
          projectType: 'work',
          isFeatured: true,
          visibility: 'public',
        }),
      );
    }

    // Soft-delete p1 -> hidden from owner list and public portfolio
    await ctx.service.deleteSeekerProject(ctx.userA, p1Id);
    const rawTable = ctx.store.getTable<SeekerPortfolioItemRow>('seeker_portfolio_items');
    expect(rawTable[p1Id]?.deleted_at).toBeTruthy();
    expect((await ctx.service.listSeekerProjects(ctx.userA)).map((p) => p.id)).not.toContain(p1Id);

    // Fill the 3rd featured slot with a new project
    await ctx.service.createSeekerProject(
      ctx.userA,
      createFeaturedProjectSchema.parse({
        id: p4Id,
        title: 'Replacement Featured',
        summary: 'Summary 4',
        projectType: 'freelance',
        isFeatured: true,
        visibility: 'public',
      }),
    );

    // Restore p1 -> preserves id & slug, unfeaturedOnRestore=true, existing 3 stay featured
    const restored = await ctx.service.restoreSeekerProject(ctx.userA, p1Id);
    expect(restored.restored).toBe(true);
    expect(restored.unfeaturedOnRestore).toBe(true);
    expect(restored.project.id).toBe(p1Id);
    expect(restored.project.slug).toBe(originalSlug);
    expect(restored.project.isFeatured).toBe(false);

    const featuredIds = (await ctx.service.listSeekerProjects(ctx.userA))
      .filter((p) => p.isFeatured)
      .map((p) => p.id)
      .sort();
    expect(featuredIds).toEqual([p2Id, p3Id, p4Id].sort());
  });

  it('enforces single centralized access rule and hides deleted/unauthorized items', async () => {
    const pPub = `${ctx.profileA}-pub`;
    const pEmp = `${ctx.profileA}-emp`;
    const pPriv = `${ctx.profileA}-priv`;
    const pDel = `${ctx.profileA}-del`;

    await ctx.service.createSeekerProject(
      ctx.userA,
      createFeaturedProjectSchema.parse({
        id: pPub,
        title: 'Public Item',
        summary: 'Visible everywhere',
        projectType: 'personal',
        visibility: 'public',
      }),
    );
    await ctx.service.createSeekerProject(
      ctx.userA,
      createFeaturedProjectSchema.parse({
        id: pEmp,
        title: 'Employer Item',
        summary: 'Employers only',
        projectType: 'work',
        visibility: 'employers_only',
      }),
    );
    await ctx.service.createSeekerProject(
      ctx.userA,
      createFeaturedProjectSchema.parse({
        id: pPriv,
        title: 'Private Item',
        summary: 'Owner only',
        projectType: 'college',
        visibility: 'only_me',
      }),
    );
    await ctx.service.createSeekerProject(
      ctx.userA,
      createFeaturedProjectSchema.parse({
        id: pDel,
        title: 'Deleted Item',
        summary: 'Gone',
        projectType: 'personal',
        visibility: 'public',
      }),
    );
    await ctx.service.deleteSeekerProject(ctx.userA, pDel);

    const pubPreview = await ctx.service.previewSeekerProjects(ctx.userA, 'public');
    expect(pubPreview.map((p) => p.id)).toEqual([pPub]);

    const empPreview = await ctx.service.previewSeekerProjects(ctx.userA, 'employer');
    expect(empPreview.map((p) => p.id).sort()).toEqual([pEmp, pPub].sort());

    const publicPortfolio = await ctx.service.getPublicPortfolioByHandle(ctx.handle);
    expect(publicPortfolio.portfolioItems.map((p) => p.id)).toEqual([pPub]);

    // Direct access rule checks
    expect(
      canViewSeekerProject(
        { kind: 'public' },
        { visibility: 'private', projectsSectionEnabled: true },
        { visibility: 'public', deletedAt: null },
      ),
    ).toBe(false);
    expect(
      canViewSeekerProject(
        { kind: 'employer_with_profile' },
        { visibility: 'public', projectsSectionEnabled: false },
        { visibility: 'employers_only', deletedAt: null },
      ),
    ).toBe(false);
    expect(
      canViewSeekerProject(
        { kind: 'owner' },
        { visibility: 'private', projectsSectionEnabled: false },
        { visibility: 'only_me', deletedAt: '2026-12-30T00:00:00Z' },
      ),
    ).toBe(false);
  });

  it('keeps slug immutable on update and builds fallback slug for Hindi titles', async () => {
    expect(buildProjectSlug('हिंदी प्रोजेक्ट', 'abcdef12-0000-0000-0000-000000000000')).toBe(
      'project-abcdef',
    );

    const created = await ctx.service.createSeekerProject(
      ctx.userA,
      createFeaturedProjectSchema.parse({
        id: `${ctx.profileA}-slug-test`,
        title: 'Original Title',
        summary: 'Summary',
        projectType: 'open_source',
        visibility: 'public',
      }),
    );

    const updated = await ctx.service.updateSeekerProject(
      ctx.userA,
      created.id,
      updateFeaturedProjectSchema.parse({
        id: created.id,
        title: 'Renamed Completely',
        summary: 'Updated summary',
        projectType: 'open_source',
        visibility: 'public',
      }),
    );
    expect(updated.slug).toBe(created.slug);
    expect(updated.title).toBe('Renamed Completely');
  });

  it('enforces required fields, date check, max 5 media, and http(s) URLs in validation', () => {
    expect(() =>
      createFeaturedProjectSchema.parse({ id: 'x', title: 'No Summary', projectType: 'personal' }),
    ).toThrow();
    expect(() =>
      createFeaturedProjectSchema.parse({
        id: 'x',
        title: 'Ongoing With End',
        summary: 's',
        projectType: 'personal',
        isOngoing: true,
        endDate: '2026-01-01',
      }),
    ).toThrow();
    expect(() =>
      createFeaturedProjectSchema.parse({
        id: 'x',
        title: 'Reversed Dates',
        summary: 's',
        projectType: 'personal',
        startDate: '2026-05-01',
        endDate: '2026-01-01',
      }),
    ).toThrow();
    expect(() =>
      createFeaturedProjectSchema.parse({
        id: 'x',
        title: 'Too Many Media',
        summary: 's',
        projectType: 'personal',
        mediaUrls: ['1', '2', '3', '4', '5', '6'],
      }),
    ).toThrow();
    expect(() =>
      createFeaturedProjectSchema.parse({
        id: 'x',
        title: 'Bad Scheme',
        summary: 's',
        projectType: 'personal',
        liveUrl: 'javascript:alert(1)',
      }),
    ).toThrow();
  });

  it('gates getPublicProjectBySlug and createSignedUrl across public, unverified employer, verified employer, and owner', async () => {
    const empVerifiedUser = randomUUID();
    const empUnverifiedUser = randomUUID();
    // Seed business_profiles row ONLY for verified employer
    ctx.store.setRow('business_profiles', randomUUID(), {
      id: randomUUID(),
      user_id: empVerifiedUser,
      company_name: 'Verified Acme',
    });

    const empProject = await ctx.service.createSeekerProject(
      ctx.userA,
      createFeaturedProjectSchema.parse({
        id: `${ctx.profileA}-gated-emp`,
        title: 'Employer Only Case Study',
        summary: 'Restricted',
        projectType: 'work',
        visibility: 'employers_only',
        coverPath: `seekers/${ctx.userA}/projects/emp-cover.png`,
      }),
    );
    const privProject = await ctx.service.createSeekerProject(
      ctx.userA,
      createFeaturedProjectSchema.parse({
        id: `${ctx.profileA}-gated-priv`,
        title: 'Owner Only Case Study',
        summary: 'Private',
        projectType: 'personal',
        visibility: 'only_me',
        coverPath: `seekers/${ctx.userA}/projects/priv-cover.png`,
      }),
    );

    ctx.createSignedUrl.mockClear();

    // 1. Public viewer -> 404, zero signed URL calls
    await expect(
      ctx.service.getPublicProjectBySlug(ctx.handle, empProject.slug!, null),
    ).rejects.toThrow(NotFoundException);
    expect(ctx.createSignedUrl).not.toHaveBeenCalled();

    // 2. Unverified employer (no business_profiles row) -> 404, zero signed URL calls
    await expect(
      ctx.service.getPublicProjectBySlug(ctx.handle, empProject.slug!, {
        id: empUnverifiedUser,
        role: 'employer',
        status: 'active',
      }),
    ).rejects.toThrow(NotFoundException);
    expect(ctx.createSignedUrl).not.toHaveBeenCalled();

    // 3. Verified employer (active + business_profiles row) -> allowed + signed URL
    const empView = await ctx.service.getPublicProjectBySlug(ctx.handle, empProject.slug!, {
      id: empVerifiedUser,
      role: 'employer',
      status: 'active',
    });
    expect(empView.id).toBe(empProject.id);
    expect(empView.signedCoverUrl).toContain('emp-cover.png');
    expect(ctx.createSignedUrl).toHaveBeenCalledTimes(1);

    // 4. Verified employer CANNOT view only_me -> 404, no additional signed URL call
    await expect(
      ctx.service.getPublicProjectBySlug(ctx.handle, privProject.slug!, {
        id: empVerifiedUser,
        role: 'employer',
        status: 'active',
      }),
    ).rejects.toThrow(NotFoundException);
    expect(ctx.createSignedUrl).toHaveBeenCalledTimes(1);

    // 5. Owner CAN view only_me -> allowed + signed URL
    const ownerView = await ctx.service.getPublicProjectBySlug(ctx.handle, privProject.slug!, {
      id: ctx.userA,
      role: 'job_seeker',
      status: 'active',
    });
    expect(ownerView.id).toBe(privProject.id);
    expect(ownerView.signedCoverUrl).toContain('priv-cover.png');
    expect(ctx.createSignedUrl).toHaveBeenCalledTimes(2);
  });

  it('uses projects as the sole gate (default true for new users) and preserves stored value when omitted on save', async () => {
    // 1. Default for new users is true
    expect(publicSectionsSchema.parse({}).projects).toBe(true);

    const project = await ctx.service.createSeekerProject(
      ctx.userA,
      createFeaturedProjectSchema.parse({
        id: `${ctx.profileA}-gate-only`,
        title: 'Gate Test Project',
        summary: 'Visibility gate check',
        projectType: 'personal',
        visibility: 'public',
      }),
    );

    // 2. When projects=false and showcase=true, projects MUST still be hidden
    const rawProfile = ctx.store.getTable<Record<string, unknown>>('job_seeker_profiles')[ctx.profileA];
    ctx.store.setRow('job_seeker_profiles', ctx.profileA, {
      ...rawProfile,
      dob: '1995-01-01',
      public_sections: {
        ...(rawProfile.public_sections as Record<string, unknown>),
        showcase: true,
        projects: false,
      },
    });

    const pubHidden = await ctx.service.getPublicPortfolioByHandle(ctx.handle);
    expect(pubHidden.portfolioItems).toHaveLength(0);
    await expect(
      ctx.service.getPublicProjectBySlug(ctx.handle, project.slug!, null),
    ).rejects.toThrow(NotFoundException);
    expect(await ctx.service.previewSeekerProjects(ctx.userA, 'public')).toHaveLength(0);

    // 3. Save that omits projects MUST NOT overwrite stored projects=false, and mirrors showcase
    const saveOmittingProjects = profileVisibilityUpdateSchema.parse({
      visibility: 'public',
      indexable: false,
      availability: 'open',
      publicSections: {
        skills: true,
      },
    });
    const afterOmit = await ctx.service.updateSeekerVisibility(ctx.userA, saveOmittingProjects);
    expect(afterOmit.publicSections.projects).toBe(false);
    expect(afterOmit.publicSections.showcase).toBe(false);

    // 4. Save that explicitly enables projects sets both projects and showcase to true
    const saveEnablingProjects = profileVisibilityUpdateSchema.parse({
      visibility: 'public',
      indexable: false,
      availability: 'open',
      publicSections: {
        projects: true,
      },
    });
    const afterEnable = await ctx.service.updateSeekerVisibility(ctx.userA, saveEnablingProjects);
    expect(afterEnable.publicSections.projects).toBe(true);
    expect(afterEnable.publicSections.showcase).toBe(true);

    const pubVisible = await ctx.service.getPublicPortfolioByHandle(ctx.handle);
    expect(pubVisible.portfolioItems.map((p) => p.id)).toContain(project.id);
  });

  it('maps Postgres MAX_FEATURED_PROJECTS trigger errors to 409 ConflictException', async () => {
    const profileId = randomUUID();
    const userId = randomUUID();
    const fakeClient = {
      from: (table: string) => {
        if (table === 'job_seeker_profiles') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: { id: profileId, user_id: userId }, error: null }),
              }),
            }),
          };
        }
        return {
          select: (_cols: string, opts?: { count?: string; head?: boolean }) => {
            if (opts?.head) {
              const chain = {
                count: 0,
                error: null,
                neq: async () => ({ count: 0, error: null }),
                then: (resolve: (v: { count: number; error: null }) => void) =>
                  resolve({ count: 0, error: null }),
              };
              return {
                eq: () => ({
                  is: () => ({
                    eq: () => chain,
                  }),
                }),
              };
            }
            return {
              eq: () => ({
                eq: () => ({
                  not: () => ({
                    maybeSingle: async () => ({
                      data: {
                        id: 'proj-restore',
                        profile_id: profileId,
                        is_featured: true,
                        deleted_at: '2026-12-30T00:00:00Z',
                      },
                      error: null,
                    }),
                  }),
                }),
              }),
            };
          },
          insert: () => ({
            select: () => ({
              maybeSingle: async () => ({
                data: null,
                error: { code: '23514', message: 'MAX_FEATURED_PROJECTS' },
              }),
            }),
          }),
          update: () => ({
            eq: () => ({
              eq: () => ({
                is: () => ({
                  select: () => ({
                    maybeSingle: async () => ({
                      data: null,
                      error: { code: '23514', message: 'MAX_FEATURED_PROJECTS' },
                    }),
                  }),
                }),
              }),
            }),
          }),
        };
      },
    };

    const dbRepo = new ProfileRepository(fakeClient as never, false);
    const payload = createFeaturedProjectSchema.parse({
      id: randomUUID(),
      title: 'Trigger Race Insert',
      summary: 'Concurrent replica hit trigger',
      projectType: 'work',
      isFeatured: true,
      visibility: 'public',
    });

    await expect(dbRepo.createSeekerProject(userId, payload)).rejects.toMatchObject({
      status: 409,
      response: { code: 'MAX_FEATURED_PROJECTS' },
    });

    await expect(
      dbRepo.updateSeekerProject(userId, payload.id, updateFeaturedProjectSchema.parse({ ...payload })),
    ).rejects.toMatchObject({
      status: 409,
      response: { code: 'MAX_FEATURED_PROJECTS' },
    });
  });
});
