import { beforeEach, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, DistrictRow, StateRow } from '@indian-job-portal/database';
import { AuditLogRepository } from '../src/database/repositories/audit-log.repository.js';
import { LocationRepository } from '../src/database/repositories/location.repository.js';
import { PersistentDatabaseStore } from '../src/database/supabase.provider.js';
import { LocationsService } from '../src/locations/locations.service.js';

const mockSupabase = {} as SupabaseClient<Database>;

describe('LocationsService custom location submissions & admin review', () => {
  let store: PersistentDatabaseStore;
  let locationRepo: LocationRepository;
  let auditLogRepo: AuditLogRepository;
  let service: LocationsService;

  const INDORE_ID = '11111111-1111-4111-8111-111111111111';

  beforeEach(() => {
    store = PersistentDatabaseStore.getInstance();
    store.clearTable('states');
    store.clearTable('districts');
    store.clearTable('pincodes');
    store.clearTable('geo_import_runs');
    store.clearTable('location_submissions');
    store.clearTable('audit_logs');

    const mp: StateRow = {
      lgd_code: 23,
      name_en: 'Madhya Pradesh',
      name_hi: 'मध्य प्रदेश',
      is_ut: false,
    };
    const ladakh: StateRow = {
      lgd_code: 37,
      name_en: 'Ladakh',
      name_hi: null,
      is_ut: true,
    };
    store.setRow('states', '23', mp);
    store.setRow('states', '37', ladakh);

    const indore: DistrictRow = {
      id: INDORE_ID,
      lgd_code: 416,
      state_code: 23,
      name_en: 'Indore',
      name_hi: null,
      is_active: true,
      source: 'lgd',
      effective_from: null,
      notes: null,
    };
    store.setRow('districts', INDORE_ID, indore);

    locationRepo = new LocationRepository(mockSupabase, true);
    auditLogRepo = new AuditLogRepository(mockSupabase, true);
    service = new LocationsService(locationRepo, undefined, undefined, auditLogRepo);
  });

  it('intercepts canonical district match without creating a submission row', async () => {
    const result = await service.submitCustomLocation(
      {
        stateCode: 23,
        customDistrictName: 'indore',
        entityType: 'job_seeker_profile',
      },
      'user-1',
    );

    expect(result).toEqual({
      status: 'matched_canonical',
      stateCode: 23,
      districtId: INDORE_ID,
    });
    const pending = await service.listSubmissions('pending', 50, 0);
    expect(pending.submissions).toHaveLength(0);
  });

  it('deduplicates concurrent/repeated custom submissions by normalized key', async () => {
    const first = await service.submitCustomLocation(
      {
        stateCode: 37,
        customDistrictName: 'Sankoo',
        entityType: 'job_seeker_profile',
      },
      'user-1',
    );
    const second = await service.submitCustomLocation(
      {
        stateCode: 37,
        customDistrictName: 'sankoo',
        entityType: 'job',
      },
      'user-2',
    );

    expect(first.status).toBe('submitted');
    expect(second.status).toBe('submitted');
    if (first.status === 'submitted' && second.status === 'submitted') {
      expect(second.submissionId).toBe(first.submissionId);
      expect(second.deduplicated).toBe(true);
    }

    const pending = await service.listSubmissions('pending', 50, 0);
    expect(pending.submissions).toHaveLength(1);
    expect(pending.submissions[0]?.occurrence_count).toBe(2);
  });

  it('enforces per-user daily cap on new pending submissions', async () => {
    for (let i = 0; i < 10; i++) {
      await service.submitCustomLocation(
        {
          stateCode: 37,
          customDistrictName: `Hamlet ${i}`,
          entityType: 'job',
        },
        'spammer-1',
      );
    }

    await expect(
      service.submitCustomLocation(
        {
          stateCode: 37,
          customDistrictName: 'Hamlet 11',
          entityType: 'job',
        },
        'spammer-1',
      ),
    ).rejects.toThrow('LOCATION_SUBMISSION_DAILY_LIMIT');
  });

  it('approves submission into manual-gazette district and appends immutable audit log', async () => {
    const submitted = await service.submitCustomLocation(
      {
        stateCode: 37,
        customDistrictName: 'Sankoo',
        entityType: 'business_profile',
      },
      'user-1',
    );
    expect(submitted.status).toBe('submitted');
    if (submitted.status !== 'submitted') return;

    const reviewed = await service.reviewSubmission(
      submitted.submissionId,
      { action: 'approve', reviewNote: 'Verified against Ladakh gazette' },
      'admin-1',
    );

    expect(reviewed.submission.status).toBe('approved');
    expect(reviewed.submission.resolved_district_id).toBeTruthy();

    const districts = await service.getDistricts(37);
    expect(districts.districts).toHaveLength(1);
    expect(districts.districts[0]?.source).toBe('manual-gazette');
    expect(districts.districts[0]?.nameEn).toBe('Sankoo');

    const logs = await auditLogRepo.findAll(10);
    expect(logs).toHaveLength(1);
    expect(logs[0]?.action).toBe('location_submission_approved');
    expect(logs[0]?.actor_id).toBe('admin-1');
  });

  it('reports unhealthy when reference tables are not yet seeded', async () => {
    const health = await service.getHealth();
    expect(health.statesCount).toBe(2);
    expect(health.activeDistrictsCount).toBe(1);
    expect(health.pincodesCount).toBe(0);
    expect(health.healthy).toBe(false);
  });
});
