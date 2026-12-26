import { describe, it, expect, vi } from 'vitest';
import { ProfilesService } from '../src/profiles/profiles.service.js';
import { mapJobRowToRecord } from '../src/jobs/jobs.service.js';
import type { JobRow } from '@indian-job-portal/database';

describe('P2 API data honesty (#8, #9)', () => {
  it('#9 getBusinessProfilePublic exposes isMsme and keeps verified false without registry flag', async () => {
    const profileRepo = {
      findBusinessProfileByPublicSlug: vi.fn().mockResolvedValue({
        id: 'internal-uuid',
        user_id: 'internal-user-uuid',
        public_slug: 'qa-malwa-motors',
        company_name: 'QA Malwa Motors Pvt Ltd',
        ownership_type: 'private_limited',
        company_size: 'Small',
        sector: 'Manufacturing',
        address: 'Plot 1',
        city: 'Indore',
        district: 'Indore',
        state: 'Madhya Pradesh',
        logo_url: null,
        website: null,
        is_msme: true,
        phone: '+919999999999',
        email: 'secret@example.com',
      }),
    };

    const service = new ProfilesService(
      profileRepo as never,
      {} as never,
      {} as never,
    );

    const pub = await service.getBusinessProfilePublic('qa-malwa-motors');
    expect(pub.isMsme).toBe(true);
    expect(pub.verified).toBe(false);
    expect(pub).not.toHaveProperty('id');
    expect(pub).not.toHaveProperty('userId');
    expect(pub).not.toHaveProperty('phone');
    expect(pub).not.toHaveProperty('email');
  });

  it('#8 mapJobRowToRecord includes expiryDate from row.expiry_date', () => {
    const row = {
      id: '11111111-1111-4111-8111-111111111111',
      public_slug: 'abc123def456',
      employer_id: '22222222-2222-4222-8222-222222222222',
      title: 'Expired Job',
      description: 'desc',
      category: 'manufacturing',
      employment_type: 'Full-time',
      experience_level: 'Fresher',
      min_pay: 10000,
      max_pay: 20000,
      city: 'Indore',
      district: 'Indore',
      state: 'MP',
      state_code: null,
      district_id: null,
      openings: 1,
      skills: [],
      is_featured: false,
      featured_until: null,
      is_active: true,
      expiry_date: '2025-01-01T00:00:00.000Z',
      source: 'web',
      created_at: '2024-12-01T00:00:00.000Z',
      updated_at: '2024-12-01T00:00:00.000Z',
    } as unknown as JobRow;

    const mapped = mapJobRowToRecord(row);
    expect(mapped.expiryDate).toBe('2025-01-01T00:00:00.000Z');
  });
});
