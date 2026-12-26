import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  NotFoundException,
} from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { CreditLedgerRow, Database, JobSeekerProfileRow } from '@indian-job-portal/database';
import { FREE_SOCIAL_POST_LIMIT, MAX_SOCIAL_POSTS } from '@indian-job-portal/validation';
import { ProfilesService } from '../src/profiles/profiles.service.js';
import { ProfileRepository } from '../src/database/repositories/profile.repository.js';
import { PersistentDatabaseStore } from '../src/database/supabase.provider.js';
import type { UserRepository } from '../src/database/repositories/user.repository.js';
import type { LocationRepository } from '../src/database/repositories/location.repository.js';
import type { CreditLedgerRepository } from '../src/database/repositories/credit-ledger.repository.js';

function seedSeeker(
  store: PersistentDatabaseStore,
  overrides: Partial<JobSeekerProfileRow> & {
    id: string;
    user_id: string;
    handle?: string | null;
    visibility?: 'private' | 'public';
    indexable?: boolean;
    availability?: 'open' | 'freelance' | 'not_looking';
    phone?: string;
    email?: string;
    address?: string;
  },
) {
  const now = new Date().toISOString();
  const row: Record<string, unknown> = {
    id: overrides.id,
    user_id: overrides.user_id,
    public_slug: `slug-${overrides.id}`,
    full_name: overrides.full_name ?? 'Test Seeker',
    photo_url: overrides.photo_url ?? null,
    cover_url: overrides.cover_url ?? null,
    seeker_type: 'individual',
    gender: 'Male',
    dob: 'dob' in overrides ? overrides.dob : '1998-05-10',
    apaar_id: overrides.apaar_id ?? 'APAAR-SECRET-1234',
    aadhaar_last_four: overrides.aadhaar_last_four ?? '4321',
    aadhaar_verified: overrides.aadhaar_verified ?? false,
    dpdp_consent_given: true,
    skills: overrides.skills ?? ['welding', 'reach me at 9876543210'],
    preferred_categories: ['manufacturing'],
    city: overrides.city ?? 'Indore',
    district: 'Indore',
    state: 'Madhya Pradesh',
    pincode: overrides.pincode ?? '452001',
    bio: overrides.bio ?? 'Call me at +91 9876543210 or email secret@example.com for work.',
    handle: overrides.handle ?? null,
    visibility: overrides.visibility ?? 'private',
    indexable: overrides.indexable ?? false,
    availability: overrides.availability ?? 'open',
    public_sections: {
      showcase: true,
      skills: true,
      experience: true,
      education: true,
      certifications: true,
      social: true,
      institutionBadge: true,
    },
    experiences: [],
    educations: [],
    certifications: [],
    source: 'direct',
    created_by: overrides.user_id,
    updated_by: overrides.user_id,
    created_at: now,
    updated_at: now,
    // Injected private fields that must never leak on public portfolio responses
    phone: overrides.phone ?? '9876543210',
    email: overrides.email ?? 'private@example.com',
    address: overrides.address ?? '42 Secret Lane, Indore',
  };
  store.setRow('job_seeker_profiles', overrides.id, row);
}

function makeSupabaseStub(): SupabaseClient<Database> {
  return {
    from: vi.fn(),
  } as unknown as SupabaseClient<Database>;
}

describe('ProfilesService portfolio, visibility & social embed entitlements', () => {
  let store: PersistentDatabaseStore;
  let profileRepo: ProfileRepository;
  let ledgerRows: CreditLedgerRow[];
  let creditLedgerRepo: CreditLedgerRepository;
  let service: ProfilesService;

  beforeEach(() => {
    store = PersistentDatabaseStore.getInstance();
    store.clearTable('job_seeker_profiles');
    store.clearTable('seeker_portfolio_items');
    store.clearTable('seeker_social_posts');
    ledgerRows = [];

    profileRepo = new ProfileRepository(makeSupabaseStub(), true);
    creditLedgerRepo = {
      findByUserId: vi.fn(async (userId: string) => ledgerRows.filter((r) => r.user_id === userId)),
    } as unknown as CreditLedgerRepository;

    service = new ProfilesService(
      profileRepo,
      {} as UserRepository,
      {} as LocationRepository,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      creditLedgerRepo,
    );
  });

  describe('updateSeekerVisibility', () => {
    it('rejects public visibility with PORTFOLIO_AGE_INELIGIBLE (403) when user is under 18 or DOB missing', async () => {
      seedSeeker(store, { id: 'p-minor', user_id: 'u-minor', dob: '2012-01-01' });
      seedSeeker(store, { id: 'p-nodob', user_id: 'u-nodob', dob: null });

      for (const userId of ['u-minor', 'u-nodob']) {
        try {
          await service.updateSeekerVisibility(userId, {
            handle: `handle-${userId}`,
            visibility: 'public',
            indexable: true,
            availability: 'open',
            publicSections: {
              showcase: true,
              skills: true,
              experience: true,
              education: true,
              certifications: true,
              social: true,
              institutionBadge: false,
            },
          });
          expect.unreachable('Expected ForbiddenException');
        } catch (err) {
          expect(err).toBeInstanceOf(ForbiddenException);
          expect((err as ForbiddenException).getResponse()).toEqual({
            code: 'PORTFOLIO_AGE_INELIGIBLE',
          });
        }
      }
    });

    it('rejects handle conflict with HANDLE_TAKEN (409) when taken by another user', async () => {
      seedSeeker(store, { id: 'p-a', user_id: 'u-a', handle: 'rohit-sharma', visibility: 'public' });
      seedSeeker(store, { id: 'p-b', user_id: 'u-b', dob: '1995-03-15' });

      try {
        await service.updateSeekerVisibility('u-b', {
          handle: 'rohit-sharma',
          visibility: 'public',
          indexable: false,
          availability: 'open',
          publicSections: {
            showcase: true,
            skills: true,
            experience: true,
            education: true,
            certifications: true,
            social: true,
            institutionBadge: false,
          },
        });
        expect.unreachable('Expected ConflictException');
      } catch (err) {
        expect(err).toBeInstanceOf(ConflictException);
        expect((err as ConflictException).getResponse()).toEqual({
          code: 'HANDLE_TAKEN',
        });
      }
    });

    it('allows eligible seeker to publish with their own unique handle', async () => {
      seedSeeker(store, { id: 'p-ok', user_id: 'u-ok', dob: '1995-03-15' });

      const updated = await service.updateSeekerVisibility('u-ok', {
        handle: 'aarav-verma',
        visibility: 'public',
        indexable: true,
        availability: 'open',
        publicSections: {
          showcase: true,
          skills: true,
          experience: true,
          education: true,
          certifications: true,
          social: true,
          institutionBadge: false,
        },
      });

      expect(updated.handle).toBe('aarav-verma');
      expect(updated.visibility).toBe('public');
      expect(updated.indexable).toBe(true);
      expect(updated.publishedAt).toBeTruthy();
    });
  });

  describe('seeker project CRUD tenant isolation', () => {
    it('prevents seeker A from editing or deleting seeker B project', async () => {
      seedSeeker(store, { id: 'p-a', user_id: 'u-a' });
      seedSeeker(store, { id: 'p-b', user_id: 'u-b' });

      const created = await service.createSeekerProject('u-b', {
        id: 'proj-b-1',
        title: 'Solar Inverter Repair',
        description: 'Fixed 5kW inverter',
        mediaUrls: [],
        skills: ['electrical'],
        clientDisplayConfirmed: false,
        isFeatured: true,
        sortOrder: 0,
      });
      expect(created.id).toBe('proj-b-1');

      await expect(
        service.updateSeekerProject('u-a', 'proj-b-1', {
          id: 'proj-b-1',
          title: 'Hijacked Title',
          mediaUrls: [],
          skills: [],
          clientDisplayConfirmed: false,
          isFeatured: false,
          sortOrder: 0,
        }),
      ).rejects.toBeInstanceOf(NotFoundException);

      await expect(service.deleteSeekerProject('u-a', 'proj-b-1')).rejects.toBeInstanceOf(
        NotFoundException,
      );

      const listB = await service.listSeekerProjects('u-b');
      expect(listB).toHaveLength(1);
      expect(listB[0]?.title).toBe('Solar Inverter Repair');
    });
  });

  describe('social post server-enforced ledger entitlements', () => {
    const sampleUrls = [
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://github.com/example/repo-2',
      'https://www.linkedin.com/posts/example-3',
      'https://www.behance.net/gallery/4',
      'https://x.com/example/status/5',
      'https://www.instagram.com/p/6',
      'https://github.com/example/repo-7',
    ];

    it('allows 2 free embeds, blocks 3rd with 402, allows 3rd with ledger unlock, blocks 7th with 400', async () => {
      seedSeeker(store, { id: 'p-s', user_id: 'u-s' });

      const initial = await service.listSeekerSocialPosts('u-s');
      expect(initial.freeLimit).toBe(FREE_SOCIAL_POST_LIMIT);
      expect(initial.allowedLimit).toBe(FREE_SOCIAL_POST_LIMIT);
      expect(initial.maxLimit).toBe(MAX_SOCIAL_POSTS);

      // 1st and 2nd succeed freely
      await service.createSeekerSocialPost('u-s', {
        id: 'sp-1',
        platform: 'youtube',
        url: sampleUrls[0]!,
        sortOrder: 0,
      });
      await service.createSeekerSocialPost('u-s', {
        id: 'sp-2',
        platform: 'github',
        url: sampleUrls[1]!,
        sortOrder: 1,
      });

      // 3rd returns 402 SOCIAL_EMBED_PAYMENT_REQUIRED with 0 purchased slots
      try {
        await service.createSeekerSocialPost('u-s', {
          id: 'sp-3',
          platform: 'linkedin',
          url: sampleUrls[2]!,
          sortOrder: 2,
        });
        expect.unreachable('Expected 402 HttpException');
      } catch (err) {
        expect(err).toBeInstanceOf(HttpException);
        expect((err as HttpException).getStatus()).toBe(HttpStatus.PAYMENT_REQUIRED);
        expect((err as HttpException).getResponse()).toEqual({
          code: 'SOCIAL_EMBED_PAYMENT_REQUIRED',
        });
      }

      // Grant 1 unlocked slot via append-only credit_ledger
      ledgerRows.push({
        id: 'led-1',
        user_id: 'u-s',
        amount: -10,
        reason: 'social_embed_slot_unlock',
        actor_id: 'u-s',
        created_at: new Date().toISOString(),
      });

      const third = await service.createSeekerSocialPost('u-s', {
        id: 'sp-3',
        platform: 'linkedin',
        url: sampleUrls[2]!,
        sortOrder: 2,
      });
      expect(third.id).toBe('sp-3');

      // Unlock enough slots to exceed MAX_SOCIAL_POSTS (still capped at 6)
      for (let i = 2; i <= 10; i++) {
        ledgerRows.push({
          id: `led-${i}`,
          user_id: 'u-s',
          amount: -10,
          reason: 'social_embed_slot_unlock',
          actor_id: 'u-s',
          created_at: new Date().toISOString(),
        });
      }

      await service.createSeekerSocialPost('u-s', {
        id: 'sp-4',
        platform: 'behance',
        url: sampleUrls[3]!,
        sortOrder: 3,
      });
      await service.createSeekerSocialPost('u-s', {
        id: 'sp-5',
        platform: 'x',
        url: sampleUrls[4]!,
        sortOrder: 4,
      });
      await service.createSeekerSocialPost('u-s', {
        id: 'sp-6',
        platform: 'instagram',
        url: sampleUrls[5]!,
        sortOrder: 5,
      });

      // 7th returns 400 SOCIAL_EMBED_MAX_REACHED
      try {
        await service.createSeekerSocialPost('u-s', {
          id: 'sp-7',
          platform: 'github',
          url: sampleUrls[6]!,
          sortOrder: 6,
        });
        expect.unreachable('Expected BadRequestException');
      } catch (err) {
        expect(err).toBeInstanceOf(BadRequestException);
        expect((err as BadRequestException).getResponse()).toEqual({
          code: 'SOCIAL_EMBED_MAX_REACHED',
        });
      }
    });
  });

  describe('getPublicPortfolioByHandle', () => {
    it('returns 404 PORTFOLIO_NOT_FOUND for private or missing handles', async () => {
      seedSeeker(store, {
        id: 'p-priv',
        user_id: 'u-priv',
        handle: 'hidden-user',
        visibility: 'private',
      });

      for (const handle of ['hidden-user', 'does-not-exist']) {
        try {
          await service.getPublicPortfolioByHandle(handle);
          expect.unreachable('Expected NotFoundException');
        } catch (err) {
          expect(err).toBeInstanceOf(NotFoundException);
          expect((err as NotFoundException).getResponse()).toEqual({
            code: 'PORTFOLIO_NOT_FOUND',
          });
        }
      }
    });

    it('strips private fields and scrubs emails/phones from public bio and skills', async () => {
      seedSeeker(store, {
        id: 'p-pub',
        user_id: 'u-pub',
        handle: 'priya-patel',
        visibility: 'public',
        full_name: 'Priya Patel',
        bio: 'Reach me at secret@example.com or +91 9876543210 or https://wa.me/919876543210',
        skills: ['CNC', 'call 9876543210'],
        phone: '9876543210',
        email: 'secret@example.com',
        dob: '1997-08-20',
        aadhaar_last_four: '9876',
        apaar_id: 'APAAR-9999',
        pincode: '452010',
        address: '99 Private Street',
      });

      const result = await service.getPublicPortfolioByHandle('PRIYA-PATEL');
      const keys = Object.keys(result);

      expect(result.handle).toBe('priya-patel');
      expect(result.bio).not.toContain('secret@example.com');
      expect(result.bio).not.toContain('9876543210');
      expect(result.bio).not.toContain('wa.me');
      expect(result.skills[1]).not.toContain('9876543210');

      for (const forbidden of [
        'phone',
        'email',
        'dob',
        'aadhaarLastFour',
        'aadhaar_last_four',
        'apaarId',
        'apaar_id',
        'pincode',
        'address',
      ]) {
        expect(keys).not.toContain(forbidden);
      }
    });
  });
});
