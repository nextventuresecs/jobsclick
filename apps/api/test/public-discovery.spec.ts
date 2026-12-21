import { describe, it, expect, beforeEach } from 'vitest';
import { PublicDiscoveryRepository } from '../src/database/repositories/public-discovery.repository.js';
import { PersistentDatabaseStore } from '../src/database/supabase.provider.js';
import { UserRepository } from '../src/database/repositories/user.repository.js';
import { ProfilesController } from '../src/profiles/profiles.controller.js';
import type { ProfilesService } from '../src/profiles/profiles.service.js';
import type { InstitutionCmsService } from '../src/profiles/institution-cms.service.js';
import { NotFoundException } from '@nestjs/common';

describe('PublicDiscoveryRepository - Opaque Slugs & Projections', () => {
  let repo: PublicDiscoveryRepository;
  const store = PersistentDatabaseStore.getInstance();

  beforeEach(() => {
    store.clearTable('business_profiles');
    store.clearTable('jobs');
    store.clearTable('institution_profiles');
    const mockUserRepo = {
      findById: async (id: string) => ({
        id,
        role: id === 'legacy-owner' ? 'intermediary' : 'employer',
        status: 'active',
        phone: '9876543210',
      }),
    } as unknown as UserRepository;

    repo = new PublicDiscoveryRepository({} as unknown as import('@supabase/supabase-js').SupabaseClient<import('@indian-job-portal/database').Database>, mockUserRepo, true);
  });

  it('rejects UUID lookups on public routes with NotFoundException (ID-02)', async () => {
    const rawUuid = '123e4567-e89b-12d3-a456-426614174000';
    await expect(repo.company(rawUuid)).rejects.toThrow(NotFoundException);
    await expect(repo.job(rawUuid)).rejects.toThrow(NotFoundException);
    await expect(repo.institution(rawUuid)).rejects.toThrow(NotFoundException);
  });

  it('resolves valid 12-char Crockford Base32 public slug without leaking UUIDs', async () => {
    const validSlug = '3m8x0b7k9w2a';
    store.setRow('business_profiles', 'biz-internal-uuid-1', {
      id: 'biz-internal-uuid-1',
      user_id: 'usr-1',
      public_slug: validSlug,
      company_name: 'Apex Manufacturing',
      ownership_type: 'Private Limited',
      company_size: 'Small',
      sector: 'Automobile',
      city: 'Indore',
      district: 'Indore',
      is_published: true,
    } as unknown as import('@indian-job-portal/database').BusinessProfileRow);

    const result = await repo.company(validSlug);
    expect(result.slug).toBe(validSlug);
    expect(result.companyName).toBe('Apex Manufacturing');
    const resultRecord = result as unknown as Record<string, unknown>;
    expect(resultRecord['id']).toBeUndefined();
    expect(resultRecord['userId']).toBeUndefined();
  });

  it('returns the directory projection for a published legacy institution with no type', async () => {
    const slug = '3m8x0b7k9w2a';
    store.setRow('institution_profiles', 'legacy-internal-id', {
      id: 'legacy-internal-id',
      user_id: 'legacy-owner',
      public_slug: slug,
      institution_name: 'Legacy Technical Institute',
      institution_type: null,
      is_published: true,
      city: 'Dhar',
      contact_email: 'legacy@example.com',
      contact_phone: '9876543210',
    });
    const controller = new ProfilesController({} as ProfilesService, {} as InstitutionCmsService, repo);

    const expected = [{
      slug,
      institutionName: 'Legacy Technical Institute',
      institutionType: 'iti',
      affiliation: null,
      establishmentYear: null,
      city: 'Dhar',
      district: null,
      state: null,
      tradesOffered: null,
      annualCapacity: null,
    }];
    await expect(controller.listPublicInstitutions({ limit: 20, offset: 0 })).resolves.toEqual(expected);
    await expect(controller.listPublicInstitutions({ type: 'iti', limit: 20, offset: 0 })).resolves.toEqual(expected);
    await expect(controller.listPublicInstitutions({ type: 'polytechnic', limit: 20, offset: 0 })).resolves.toEqual([]);
  });
});
