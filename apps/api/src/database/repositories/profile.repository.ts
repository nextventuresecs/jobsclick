import { Injectable, Inject, Optional, InternalServerErrorException } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import { generatePublicSlug, isTestEnv, isStrictEnv } from '@indian-job-portal/validation';
import type {
  Database,
  JobSeekerProfileRow,
  BusinessProfileRow,
  InstitutionProfileRow,
  InstitutionSponsorshipRow,
} from '@indian-job-portal/database';
import { SUPABASE_CLIENT, PersistentDatabaseStore } from '../supabase.provider.js';
import {
  type AuthorizationContext,
  requireAuthorizationContext,
  assertTenantMatchOrAdmin,
} from '../../auth/authorization-context.js';

@Injectable()
export class ProfileRepository {
  private persistentStore = PersistentDatabaseStore.getInstance();
  private isTestMode = isTestEnv();

  constructor(
    @Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient<Database>,
    @Optional() isTestMode?: boolean,
  ) {
    if (isTestEnv() && typeof isTestMode === 'boolean') {
      this.isTestMode = isTestMode;
    }
  }

  // ==========================================
  // Job Seeker Profiles
  // ==========================================
  async findSeekerProfileByUserId(userId: string): Promise<JobSeekerProfileRow | null> {
    if (!this.isTestMode) {
      try {
        const { data, error } = await this.supabase
          .from('job_seeker_profiles')
          .select('*')
          .eq('user_id', userId)
          .maybeSingle();
        if (error) {
          throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
        }
        return (data as JobSeekerProfileRow) || null;
      } catch (err) {
        if (isStrictEnv() || err instanceof InternalServerErrorException) {
          throw err instanceof InternalServerErrorException ? err : new InternalServerErrorException('DATABASE_ERROR');
        }
      }
    }
    const profiles = this.persistentStore.getTable<JobSeekerProfileRow>('job_seeker_profiles');
    return Object.values(profiles).find((p) => p.user_id === userId) || null;
  }

  /** Batch-fetch seeker profiles keyed by user_id to eliminate N+1 loops. */
  async findSeekerProfilesByUserIds(userIds: string[]): Promise<Map<string, JobSeekerProfileRow>> {
    const uniqueIds = [...new Set(userIds.filter(Boolean))];
    const result = new Map<string, JobSeekerProfileRow>();
    if (uniqueIds.length === 0) return result;

    if (!this.isTestMode) {
      const CHUNK_SIZE = 200;
      let succeeded = true;
      for (let i = 0; i < uniqueIds.length; i += CHUNK_SIZE) {
        const chunk = uniqueIds.slice(i, i + CHUNK_SIZE);
        try {
          const { data, error } = await this.supabase
            .from('job_seeker_profiles')
            .select('*')
            .in('user_id', chunk);
          if (error) {
            throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
          }
          for (const row of (data ?? []) as unknown as JobSeekerProfileRow[]) {
            result.set(row.user_id, row);
          }
        } catch (err) {
          succeeded = false;
          if (isStrictEnv() || err instanceof InternalServerErrorException) {
            throw err instanceof InternalServerErrorException
              ? err
              : new InternalServerErrorException('DATABASE_ERROR');
          }
        }
      }
      if (succeeded) return result;
    }

    const idSet = new Set(uniqueIds);
    const profiles = this.persistentStore.getTable<JobSeekerProfileRow>('job_seeker_profiles');
    for (const p of Object.values(profiles)) {
      if (idSet.has(p.user_id)) {
        result.set(p.user_id, p);
      }
    }
    return result;
  }

  async findSeekerProfileById(id: string): Promise<JobSeekerProfileRow | null> {
    if (!this.isTestMode) {
      try {
        const { data, error } = await this.supabase
          .from('job_seeker_profiles')
          .select('*')
          .eq('id', id)
          .maybeSingle();
        if (error) {
          throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
        }
        return (data as JobSeekerProfileRow) || null;
      } catch (err) {
        if (isStrictEnv() || err instanceof InternalServerErrorException) {
          throw err instanceof InternalServerErrorException ? err : new InternalServerErrorException('DATABASE_ERROR');
        }
      }
    }
    const profiles = this.persistentStore.getTable<JobSeekerProfileRow>('job_seeker_profiles');
    return profiles[id] || null;
  }

  async findSeekerProfileByPublicSlug(slug: string): Promise<JobSeekerProfileRow | null> {
    if (!this.isTestMode) {
      try {
        const { data, error } = await this.supabase
          .from('job_seeker_profiles')
          .select('*')
          .eq('public_slug', slug)
          .maybeSingle();
        if (error) {
          throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
        }
        return (data as JobSeekerProfileRow) || null;
      } catch (err) {
        if (isStrictEnv() || err instanceof InternalServerErrorException) {
          throw err instanceof InternalServerErrorException ? err : new InternalServerErrorException('DATABASE_ERROR');
        }
      }
    }
    const profiles = this.persistentStore.getTable<JobSeekerProfileRow>('job_seeker_profiles');
    return Object.values(profiles).find((p) => p.public_slug === slug) || null;
  }

  async saveSeekerProfile(profile: JobSeekerProfileRow): Promise<JobSeekerProfileRow> {
    if (!profile.public_slug) {
      profile.public_slug = generatePublicSlug();
    }
    this.persistentStore.setRow('job_seeker_profiles', profile.id, profile);

    try {
      const { error } = await this.supabase.from('job_seeker_profiles').upsert(profile);
      if (error && !this.isTestMode) {
        throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
      }
    } catch (err) {
      if (!this.isTestMode) throw err;
    }

    return profile;
  }

  async findStudentsByInstitution(institutionId: string): Promise<JobSeekerProfileRow[]> {
    const profiles = this.persistentStore.getTable<JobSeekerProfileRow>('job_seeker_profiles');
    const local = Object.values(profiles).filter((p) => p.institution_id === institutionId);

    if (this.supabase) {
      try {
        const { data, error } = await this.supabase
          .from('job_seeker_profiles')
          .select('*')
          .eq('institution_id', institutionId);
        if (error && !this.isTestMode) {
          throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
        }
        if (data && data.length > 0) {
          const dbRows = data as unknown as JobSeekerProfileRow[];
          const ids = new Set(local.map((p) => p.id));
          return [...local, ...dbRows.filter((r) => !ids.has(r.id))];
        }
      } catch (err) {
        if (isStrictEnv() || err instanceof InternalServerErrorException) {
          throw err instanceof InternalServerErrorException ? err : new InternalServerErrorException('DATABASE_ERROR');
        }
      }
    }
    return local;
  }

  async findStudentsByInstitutionScoped(
    ctx: AuthorizationContext,
    institutionId: string,
  ): Promise<JobSeekerProfileRow[]> {
    const verified = requireAuthorizationContext(ctx);
    assertTenantMatchOrAdmin(verified, institutionId);
    return this.findStudentsByInstitution(institutionId);
  }

  async markSeekerSponsored(
    seekerUserIdOrProfileId: string,
    isSponsored: boolean,
  ): Promise<JobSeekerProfileRow | null> {
    let profile = await this.findSeekerProfileByUserId(seekerUserIdOrProfileId);
    if (!profile) {
      profile = await this.findSeekerProfileById(seekerUserIdOrProfileId);
    }
    if (!profile) return null;

    profile.is_sponsored = isSponsored;
    profile.updated_at = new Date().toISOString();
    return this.saveSeekerProfile(profile);
  }

  // ==========================================
  // Business Profiles
  // ==========================================
  async findBusinessProfileByUserId(userId: string): Promise<BusinessProfileRow | null> {
    if (!this.isTestMode) {
      try {
        const { data, error } = await this.supabase
          .from('business_profiles')
          .select('*')
          .eq('user_id', userId)
          .maybeSingle();
        if (error) {
          throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
        }
        return (data as BusinessProfileRow) || null;
      } catch (err) {
        if (isStrictEnv() || err instanceof InternalServerErrorException) {
          throw err instanceof InternalServerErrorException ? err : new InternalServerErrorException('DATABASE_ERROR');
        }
      }
    }
    const profiles = this.persistentStore.getTable<BusinessProfileRow>('business_profiles');
    return Object.values(profiles).find((p) => p.user_id === userId) || null;
  }

  /** Batch-fetch business profiles keyed by user_id to eliminate N+1 loops. */
  async findBusinessProfilesByUserIds(userIds: string[]): Promise<Map<string, BusinessProfileRow>> {
    const uniqueIds = [...new Set(userIds.filter(Boolean))];
    const result = new Map<string, BusinessProfileRow>();
    if (uniqueIds.length === 0) return result;

    if (!this.isTestMode) {
      const CHUNK_SIZE = 200;
      let succeeded = true;
      for (let i = 0; i < uniqueIds.length; i += CHUNK_SIZE) {
        const chunk = uniqueIds.slice(i, i + CHUNK_SIZE);
        try {
          const { data, error } = await this.supabase
            .from('business_profiles')
            .select('*')
            .in('user_id', chunk);
          if (error) {
            throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
          }
          for (const row of (data ?? []) as unknown as BusinessProfileRow[]) {
            result.set(row.user_id, row);
          }
        } catch (err) {
          succeeded = false;
          if (isStrictEnv() || err instanceof InternalServerErrorException) {
            throw err instanceof InternalServerErrorException
              ? err
              : new InternalServerErrorException('DATABASE_ERROR');
          }
        }
      }
      if (succeeded) return result;
    }

    const idSet = new Set(uniqueIds);
    const profiles = this.persistentStore.getTable<BusinessProfileRow>('business_profiles');
    for (const p of Object.values(profiles)) {
      if (idSet.has(p.user_id)) {
        result.set(p.user_id, p);
      }
    }
    return result;
  }

  async findBusinessProfileById(id: string): Promise<BusinessProfileRow | null> {
    if (!this.isTestMode) {
      try {
        const { data, error } = await this.supabase
          .from('business_profiles')
          .select('*')
          .eq('id', id)
          .maybeSingle();
        if (error) {
          throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
        }
        return (data as BusinessProfileRow) || null;
      } catch (err) {
        if (isStrictEnv() || err instanceof InternalServerErrorException) {
          throw err instanceof InternalServerErrorException ? err : new InternalServerErrorException('DATABASE_ERROR');
        }
      }
    }
    const profiles = this.persistentStore.getTable<BusinessProfileRow>('business_profiles');
    return profiles[id] || null;
  }

  async findBusinessProfileByPublicSlug(slug: string): Promise<BusinessProfileRow | null> {
    if (!this.isTestMode) {
      try {
        const { data, error } = await this.supabase
          .from('business_profiles')
          .select('*')
          .eq('public_slug', slug)
          .maybeSingle();
        if (error) {
          throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
        }
        return (data as BusinessProfileRow) || null;
      } catch (err) {
        if (isStrictEnv() || err instanceof InternalServerErrorException) {
          throw err instanceof InternalServerErrorException ? err : new InternalServerErrorException('DATABASE_ERROR');
        }
      }
    }
    const profiles = this.persistentStore.getTable<BusinessProfileRow>('business_profiles');
    return Object.values(profiles).find((p) => p.public_slug === slug) || null;
  }

  async saveBusinessProfile(profile: BusinessProfileRow): Promise<BusinessProfileRow> {
    if (!profile.public_slug) {
      profile.public_slug = generatePublicSlug();
    }
    if (this.isTestMode) {
      const previous = this.persistentStore.getTable<BusinessProfileRow>('business_profiles')[profile.id];
      this.persistentStore.setRow('business_profiles', profile.id, {
        ...profile,
        social_media: profile.social_media === undefined ? previous?.social_media : profile.social_media,
      });
      return profile;
    }

    const { error } = await this.supabase.from('business_profiles').upsert(profile);
    if (error) {
      throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
    }

    return profile;
  }

  async findBusinessProfilesByFilters(filters: {
    district?: string;
    sector?: string;
    companySize?: string;
  }): Promise<BusinessProfileRow[]> {
    if (!this.isTestMode) {
      try {
        let query = this.supabase.from('business_profiles').select('*');
        if (filters.district) query = query.ilike('district', filters.district);
        if (filters.sector) query = query.ilike('sector', filters.sector);
        if (filters.companySize) query = query.eq('company_size', filters.companySize);
        const { data, error } = await query;
        if (error) {
          throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
        }
        return (data as unknown as BusinessProfileRow[]) || [];
      } catch (err) {
        if (isStrictEnv() || err instanceof InternalServerErrorException) {
          throw err instanceof InternalServerErrorException ? err : new InternalServerErrorException('DATABASE_ERROR');
        }
      }
    }
    const profiles = this.persistentStore.getTable<BusinessProfileRow>('business_profiles');
    return Object.values(profiles).filter((p) => {
      if (filters.district && p.district?.toLowerCase() !== filters.district.toLowerCase()) return false;
      if (filters.sector && p.sector?.toLowerCase() !== filters.sector.toLowerCase()) return false;
      if (filters.companySize && p.company_size?.toLowerCase() !== filters.companySize.toLowerCase()) return false;
      return true;
    });
  }

  async getAllBusinessProfiles(): Promise<BusinessProfileRow[]> {
    if (!this.isTestMode) {
      try {
        const { data, error } = await this.supabase.from('business_profiles').select('*');
        if (error) {
          throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
        }
        return (data as unknown as BusinessProfileRow[]) || [];
      } catch (err) {
        if (isStrictEnv() || err instanceof InternalServerErrorException) {
          throw err instanceof InternalServerErrorException ? err : new InternalServerErrorException('DATABASE_ERROR');
        }
      }
    }
    const profiles = this.persistentStore.getTable<BusinessProfileRow>('business_profiles');
    return Object.values(profiles);
  }

  // ==========================================
  // Institution Profiles
  // ==========================================
  async findInstitutionProfileByUserId(userId: string): Promise<InstitutionProfileRow | null> {
    const profiles = this.persistentStore.getTable<InstitutionProfileRow>('institution_profiles');
    const local = Object.values(profiles).find((p) => p.user_id === userId);
    if (local) return local;

    if (this.supabase) {
      try {
        const { data, error } = await this.supabase
          .from('institution_profiles')
          .select('*')
          .eq('user_id', userId)
          .maybeSingle();
        if (error && !this.isTestMode) {
          throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
        }
        if (data) return data as InstitutionProfileRow;
      } catch (err) {
        if (isStrictEnv() || err instanceof InternalServerErrorException) {
          throw err instanceof InternalServerErrorException ? err : new InternalServerErrorException('DATABASE_ERROR');
        }
      }
    }
    return null;
  }

  async findInstitutionProfileById(id: string): Promise<InstitutionProfileRow | null> {
    const profiles = this.persistentStore.getTable<InstitutionProfileRow>('institution_profiles');
    if (profiles[id]) return profiles[id];

    if (this.supabase) {
      try {
        const { data, error } = await this.supabase
          .from('institution_profiles')
          .select('*')
          .eq('id', id)
          .maybeSingle();
        if (error && !this.isTestMode) {
          throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
        }
        if (data) return data as InstitutionProfileRow;
      } catch (err) {
        if (isStrictEnv() || err instanceof InternalServerErrorException) {
          throw err instanceof InternalServerErrorException ? err : new InternalServerErrorException('DATABASE_ERROR');
        }
      }
    }
    return null;
  }

  async findInstitutionProfileByPublicSlug(slug: string): Promise<InstitutionProfileRow | null> {
    if (!this.isTestMode) {
      try {
        const { data, error } = await this.supabase
          .from('institution_profiles')
          .select('*')
          .eq('public_slug', slug)
          .maybeSingle();
        if (error) {
          throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
        }
        return (data as InstitutionProfileRow) || null;
      } catch (err) {
        if (isStrictEnv() || err instanceof InternalServerErrorException) {
          throw err instanceof InternalServerErrorException ? err : new InternalServerErrorException('DATABASE_ERROR');
        }
      }
    }
    const profiles = this.persistentStore.getTable<InstitutionProfileRow>('institution_profiles');
    return Object.values(profiles).find((p) => p.public_slug === slug) || null;
  }

  async saveInstitutionProfile(profile: InstitutionProfileRow): Promise<InstitutionProfileRow> {
    if (!profile.public_slug) {
      profile.public_slug = generatePublicSlug();
    }
    this.persistentStore.setRow('institution_profiles', profile.id, profile);

    try {
      const { error } = await this.supabase.from('institution_profiles').upsert(profile);
      if (error && !this.isTestMode) {
        throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
      }
    } catch (err) {
      if (!this.isTestMode) throw err;
    }

    return profile;
  }

  // ==========================================
  // Concurrency & Sponsorship Persistence (WAL-05)
  // ==========================================
  async withLock<T>(institutionId: string, fn: () => Promise<T>): Promise<T> {
    return this.persistentStore.withLock(institutionId, fn);
  }

  async saveSponsorship(record: InstitutionSponsorshipRow): Promise<InstitutionSponsorshipRow> {
    const { error } = await this.supabase.from('institution_sponsorships').upsert(record);
    if (error) {
      throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
    }

    return record;
  }

  async findSponsorshipsByInstitutionId(institutionId: string): Promise<InstitutionSponsorshipRow[]> {
    const { data, error } = await this.supabase
      .from('institution_sponsorships')
      .select('*')
      .eq('institution_id', institutionId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
    }
    return (data as unknown as InstitutionSponsorshipRow[]) || [];
  }

  async findActiveSponsorshipByInstitutionId(institutionId: string): Promise<InstitutionSponsorshipRow | null> {
    const { data, error } = await this.supabase
      .from('institution_sponsorships')
      .select('*')
      .eq('institution_id', institutionId)
      .eq('status', 'active')
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .maybeSingle();

    if (error) {
      throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
    }
    return (data as unknown as InstitutionSponsorshipRow) || null;
  }

  async findSponsorshipById(id: string): Promise<InstitutionSponsorshipRow | null> {
    if (!this.isTestMode) {
      try {
        const { data, error } = await this.supabase
          .from('institution_sponsorships')
          .select('*')
          .eq('id', id)
          .maybeSingle();
        if (error) {
          throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
        }
        return (data as unknown as InstitutionSponsorshipRow) || null;
      } catch (err) {
        if (isStrictEnv() || err instanceof InternalServerErrorException) {
          throw err instanceof InternalServerErrorException
            ? err
            : new InternalServerErrorException('DATABASE_ERROR');
        }
      }
    }
    try {
      const { data, error } = await this.supabase
        .from('institution_sponsorships')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (!error && data) {
        return data as unknown as InstitutionSponsorshipRow;
      }
    } catch {
      // Fallback to in-memory test store when PostgREST is offline
    }
    const grants = this.persistentStore.getTable<InstitutionSponsorshipRow>('institution_sponsorships');
    return grants[id] || null;
  }

  async claimSponsorshipSeats(institutionId: string, profileIds: string[]): Promise<number> {
    if (profileIds.length === 0) return 0;

    const rpc = this.supabase.rpc as unknown as (
      fn: string,
      args: Record<string, unknown>,
    ) => Promise<{ data: unknown; error: { message?: string } | null }>;

    try {
      const { data, error } = await rpc('rpc_claim_sponsorship_seats', {
        p_inst: institutionId,
        p_profile_ids: profileIds,
      });
      if (!error) {
        return typeof data === 'number' ? data : 0;
      }
      if (!this.isTestMode || isStrictEnv()) {
        throw new InternalServerErrorException(
          `DATABASE_ERROR: ${error.message || 'rpc_claim_sponsorship_seats failed'}`,
        );
      }
    } catch (err) {
      if (!this.isTestMode || isStrictEnv() || err instanceof InternalServerErrorException) {
        throw err instanceof InternalServerErrorException
          ? err
          : new InternalServerErrorException('DATABASE_ERROR');
      }
    }

    // Test-mode fallback when local PostgREST RPC is unavailable
    const grants = this.persistentStore.getTable<InstitutionSponsorshipRow>('institution_sponsorships');
    const nowMs = Date.now();
    const activeGrant = Object.values(grants).find(
      (g) =>
        g.institution_id === institutionId &&
        g.status === 'active' &&
        new Date(g.expires_at).getTime() > nowMs &&
        (g.student_cap ?? 0) > (g.seats_used ?? 0),
    );
    if (!activeGrant) return 0;

    const profiles = this.persistentStore.getTable<JobSeekerProfileRow>('job_seeker_profiles');
    let claimed = 0;
    const free = (activeGrant.student_cap ?? 0) - (activeGrant.seats_used ?? 0);
    for (const profileId of profileIds) {
      if (claimed >= free) break;
      const profile = profiles[profileId];
      if (profile && profile.institution_id === institutionId && !profile.sponsorship_id) {
        this.persistentStore.setRow('job_seeker_profiles', profileId, {
          ...profile,
          sponsorship_id: activeGrant.id,
          is_sponsored: true,
        });
        claimed += 1;
      }
    }
    if (claimed > 0) {
      this.persistentStore.setRow('institution_sponsorships', activeGrant.id, {
        ...activeGrant,
        seats_used: (activeGrant.seats_used ?? 0) + claimed,
      });
    }
    return claimed;
  }

  async findSponsorshipByIdempotencyKey(key: string): Promise<InstitutionSponsorshipRow | null> {
    const { data, error } = await this.supabase
      .from('institution_sponsorships')
      .select('*')
      .eq('idempotency_key', key)
      .maybeSingle();

    if (error) {
      throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
    }
    return (data as unknown as InstitutionSponsorshipRow) || null;
  }
}
