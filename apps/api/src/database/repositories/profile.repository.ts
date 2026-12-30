import { Injectable, Inject, Optional, ConflictException, InternalServerErrorException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { SupabaseClient } from '@supabase/supabase-js';
import {
  generatePublicSlug,
  isTestEnv,
  isStrictEnv,
  isUuid,
  buildProjectSlug,
  MAX_FEATURED_PROJECTS,
  type InstitutionStudentApplication,
  type InstitutionStudentMessage,
  type PortfolioItem,
  type ProfileVisibilityUpdateInput,
  type PublicSectionsConfig,
  type SocialPostItem,
  type SocialPlatform,
  type AvailabilityStatus,
  type ProfileVisibility,
} from '@indian-job-portal/validation';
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

export interface SeekerVisibilityFields {
  handle: string | null;
  visibility: ProfileVisibility;
  indexable: boolean;
  availability: AvailabilityStatus;
  public_sections: PublicSectionsConfig;
  published_at: string | null;
}

export interface SeekerPortfolioItemRow {
  id: string;
  profile_id: string;
  slug: string;
  title: string;
  summary: string | null;
  project_type: string;
  cover_path: string | null;
  problem: string | null;
  contribution: string | null;
  outcome: string | null;
  role: string | null;
  team_mode: string | null;
  description: string | null;
  media_urls: string[];
  external_url: string | null;
  live_url: string | null;
  repo_url: string | null;
  video_url: string | null;
  start_date: string | null;
  end_date: string | null;
  is_ongoing: boolean;
  skills: string[];
  completed_month: number | null;
  completed_year: number | null;
  client_name: string | null;
  client_display_confirmed: boolean;
  visibility: 'public' | 'employers_only' | 'only_me';
  is_featured: boolean;
  sort_order: number;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SeekerSocialPostRow {
  id: string;
  profile_id: string;
  platform: SocialPlatform;
  url: string;
  title: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface PublicPortfolioSourceRecord {
  user_id?: string | null;
  handle: string;
  full_name: string;
  photo_url: string | null;
  cover_url: string | null;
  headline: string | null;
  employment_type: string | null;
  work_mode: string | null;
  notice_period: string | null;
  social_links: Record<string, unknown> | null;
  city: string | null;
  state: string | null;
  availability: AvailabilityStatus;
  indexable: boolean;
  bio: string | null;
  skills: string[];
  experiences: Array<Record<string, unknown>>;
  educations: Array<Record<string, unknown>>;
  certifications: Array<Record<string, unknown>>;
  institution_name: string | null;
  is_verified: boolean;
  public_sections: PublicSectionsConfig;
  portfolio_items: SeekerPortfolioItemRow[];
  social_posts: SeekerSocialPostRow[];
}

const DEFAULT_PUBLIC_SECTIONS: PublicSectionsConfig = {
  showcase: true,
  projects: true,
  skills: true,
  experience: true,
  education: true,
  certifications: true,
  social: true,
  institutionBadge: false,
};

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
    if (this.isTestMode) {
      this.persistentStore.setRow('job_seeker_profiles', profile.id, profile);
    }

    try {
      const { error } = await this.supabase.from('job_seeker_profiles').upsert(profile);
      if (error) throw error;
    } catch {
      if (!this.isTestMode) throw new InternalServerErrorException('DATABASE_ERROR');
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
    if (this.isTestMode) {
      const profiles = this.persistentStore.getTable<InstitutionProfileRow>('institution_profiles');
      const local = Object.values(profiles).find((p) => p.user_id === userId);
      if (local) return local;
    }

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
    if (this.isTestMode) {
      const profiles = this.persistentStore.getTable<InstitutionProfileRow>('institution_profiles');
      if (profiles[id]) return profiles[id];
    }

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
    if (this.isTestMode) {
      this.persistentStore.setRow('institution_profiles', profile.id, profile);
    }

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

    try {
      const { data, error } = await this.supabase.rpc('rpc_claim_sponsorship_seats', {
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

  // ==========================================
  // Seeker Visibility, Portfolio Projects & Social Posts
  // ==========================================
  private untypedTable(name: string) {
    return (this.supabase as unknown as SupabaseClient).from(name);
  }

  async findSeekerProfileByHandle(
    handle: string,
  ): Promise<(JobSeekerProfileRow & Partial<SeekerVisibilityFields>) | null> {
    const normalized = handle.trim().toLowerCase();
    if (!normalized) return null;

    if (!this.isTestMode) {
      try {
        const { data, error } = await this.untypedTable('job_seeker_profiles')
          .select('*')
          .eq('handle', normalized)
          .maybeSingle();
        if (error) {
          throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
        }
        return (data as unknown as (JobSeekerProfileRow & Partial<SeekerVisibilityFields>)) || null;
      } catch (err) {
        if (isStrictEnv() || err instanceof InternalServerErrorException) {
          throw err instanceof InternalServerErrorException
            ? err
            : new InternalServerErrorException('DATABASE_ERROR');
        }
      }
    }

    const profiles = this.persistentStore.getTable<JobSeekerProfileRow & Partial<SeekerVisibilityFields>>(
      'job_seeker_profiles',
    );
    return Object.values(profiles).find((p) => p.handle?.toLowerCase() === normalized) || null;
  }

  async updateSeekerVisibility(
    userId: string,
    input: ProfileVisibilityUpdateInput,
  ): Promise<(JobSeekerProfileRow & SeekerVisibilityFields) | null> {
    const existing = await this.findSeekerProfileByUserId(userId) as
      | (JobSeekerProfileRow & Partial<SeekerVisibilityFields>)
      | null;
    if (!existing) return null;

    const now = new Date().toISOString();
    const nextHandle =
      input.handle !== undefined
        ? input.handle.trim().toLowerCase()
        : (existing.handle ?? null);
    const nextPublishedAt =
      input.visibility === 'public' ? (existing.published_at ?? now) : null;
    const existingSections: Partial<PublicSectionsConfig> =
      existing.public_sections && typeof existing.public_sections === 'object'
        ? existing.public_sections
        : {};
    const incomingSections = input.publicSections ?? {};
    const resolvedProjects =
      incomingSections.projects !== undefined
        ? incomingSections.projects
        : existingSections.projects !== undefined
          ? existingSections.projects
          : DEFAULT_PUBLIC_SECTIONS.projects;
    const mergedSections: PublicSectionsConfig = {
      ...DEFAULT_PUBLIC_SECTIONS,
      ...existingSections,
      ...incomingSections,
      projects: resolvedProjects,
      // showcase gates nothing else (only legacy /p/[handle] ProjectsShowcaseSection)
      showcase: resolvedProjects,
    };

    const patch: SeekerVisibilityFields & { updated_at: string; updated_by: string } = {
      handle: nextHandle,
      visibility: input.visibility,
      indexable: input.indexable,
      availability: input.availability,
      public_sections: mergedSections,
      published_at: nextPublishedAt,
      updated_at: now,
      updated_by: userId,
    };

    const merged: JobSeekerProfileRow & SeekerVisibilityFields = {
      ...existing,
      ...patch,
    };

    if (this.isTestMode) {
      this.persistentStore.setRow('job_seeker_profiles', existing.id, merged);
      return merged;
    }

    const { data, error } = await this.untypedTable('job_seeker_profiles')
      .update(patch)
      .eq('user_id', userId)
      .select('*')
      .maybeSingle();

    if (error) {
      throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
    }
    return (data as unknown as (JobSeekerProfileRow & SeekerVisibilityFields)) || merged;
  }

  private readonly profileLocks = new Map<string, Promise<unknown>>();

  private async withProfileLock<T>(profileId: string, fn: () => Promise<T>): Promise<T> {
    const previous = this.profileLocks.get(profileId) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chained = previous.then(() => current);
    this.profileLocks.set(profileId, chained);
    await previous;
    try {
      return await fn();
    } finally {
      release();
      if (this.profileLocks.get(profileId) === chained) {
        this.profileLocks.delete(profileId);
      }
    }
  }

  private mapSeekerProjectDbError(error: { code?: string; message: string }): never {
    if (error.message?.includes('MAX_FEATURED_PROJECTS')) {
      throw new ConflictException({ code: 'MAX_FEATURED_PROJECTS' });
    }
    throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
  }

  private async countActiveFeaturedProjects(
    profileId: string,
    excludeProjectId?: string,
  ): Promise<number> {
    if (this.isTestMode) {
      const table = this.persistentStore.getTable<SeekerPortfolioItemRow>('seeker_portfolio_items');
      return Object.values(table).filter(
        (row) =>
          row.profile_id === profileId &&
          !row.deleted_at &&
          row.is_featured &&
          row.id !== excludeProjectId,
      ).length;
    }

    let query = this.untypedTable('seeker_portfolio_items')
      .select('id', { count: 'exact', head: true })
      .eq('profile_id', profileId)
      .is('deleted_at', null)
      .eq('is_featured', true);
    if (excludeProjectId) {
      query = query.neq('id', excludeProjectId);
    }
    const { count, error } = await query;
    if (error) {
      throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
    }
    return count ?? 0;
  }

  async listSeekerProjects(userId: string): Promise<SeekerPortfolioItemRow[]> {
    const profile = await this.findSeekerProfileByUserId(userId);
    if (!profile) return [];

    if (!this.isTestMode) {
      try {
        const { data, error } = await this.untypedTable('seeker_portfolio_items')
          .select('*')
          .eq('profile_id', profile.id)
          .is('deleted_at', null)
          .order('is_featured', { ascending: false })
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: false });
        if (error) {
          throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
        }
        return (data as unknown as SeekerPortfolioItemRow[]) || [];
      } catch (err) {
        if (isStrictEnv() || err instanceof InternalServerErrorException) {
          throw err instanceof InternalServerErrorException
            ? err
            : new InternalServerErrorException('DATABASE_ERROR');
        }
      }
    }

    const rows = this.persistentStore.getTable<SeekerPortfolioItemRow>('seeker_portfolio_items');
    return Object.values(rows)
      .filter((row) => row.profile_id === profile.id && !row.deleted_at)
      .sort((a, b) => Number(b.is_featured) - Number(a.is_featured) || a.sort_order - b.sort_order);
  }

  async createSeekerProject(userId: string, item: PortfolioItem): Promise<SeekerPortfolioItemRow | null> {
    const profile = await this.findSeekerProfileByUserId(userId);
    if (!profile) return null;

    return this.withProfileLock(profile.id, async () => {
      if (item.isFeatured) {
        const activeFeatured = await this.countActiveFeaturedProjects(profile.id);
        if (activeFeatured >= MAX_FEATURED_PROJECTS) {
          throw new ConflictException({ code: 'MAX_FEATURED_PROJECTS' });
        }
      }

      const now = new Date().toISOString();
      const row: SeekerPortfolioItemRow = {
        id: item.id,
        profile_id: profile.id,
        slug: item.slug?.trim() || buildProjectSlug(item.title, item.id),
        title: item.title,
        summary: item.summary ?? null,
        project_type: item.projectType ?? 'personal',
        cover_path: item.coverPath ?? null,
        problem: item.problem ?? null,
        contribution: item.contribution ?? null,
        outcome: item.outcome ?? null,
        role: item.role ?? null,
        team_mode: item.teamMode ?? null,
        description: item.description ?? null,
        media_urls: item.mediaUrls ?? [],
        external_url: item.externalUrl || null,
        live_url: item.liveUrl || null,
        repo_url: item.repoUrl || null,
        video_url: item.videoUrl || null,
        start_date: item.startDate ?? null,
        end_date: item.endDate ?? null,
        is_ongoing: Boolean(item.isOngoing),
        skills: item.skills ?? [],
        completed_month: item.completedMonth ?? null,
        completed_year: item.completedYear ?? null,
        client_name: item.clientName ?? null,
        client_display_confirmed: item.clientDisplayConfirmed ?? false,
        visibility: item.visibility ?? 'only_me',
        is_featured: Boolean(item.isFeatured),
        sort_order: item.sortOrder ?? 0,
        deleted_at: null,
        created_at: now,
        updated_at: now,
      };

      if (this.isTestMode) {
        this.persistentStore.setRow('seeker_portfolio_items', row.id, row);
        return row;
      }

      const { data, error } = await this.untypedTable('seeker_portfolio_items')
        .insert(row)
        .select('*')
        .maybeSingle();

      if (error) {
        this.mapSeekerProjectDbError(error);
      }
      return (data as unknown as SeekerPortfolioItemRow) || row;
    });
  }

  async updateSeekerProject(
    userId: string,
    projectId: string,
    item: Omit<PortfolioItem, 'slug'>,
  ): Promise<SeekerPortfolioItemRow | null> {
    const profile = await this.findSeekerProfileByUserId(userId);
    if (!profile) return null;

    return this.withProfileLock(profile.id, async () => {
      if (item.isFeatured) {
        const otherFeatured = await this.countActiveFeaturedProjects(profile.id, projectId);
        if (otherFeatured >= MAX_FEATURED_PROJECTS) {
          throw new ConflictException({ code: 'MAX_FEATURED_PROJECTS' });
        }
      }

      const now = new Date().toISOString();
      // Slug is intentionally excluded so it remains immutable after creation.
      const patch = {
        title: item.title,
        summary: item.summary ?? null,
        project_type: item.projectType ?? 'personal',
        cover_path: item.coverPath ?? null,
        problem: item.problem ?? null,
        contribution: item.contribution ?? null,
        outcome: item.outcome ?? null,
        role: item.role ?? null,
        team_mode: item.teamMode ?? null,
        description: item.description ?? null,
        media_urls: item.mediaUrls ?? [],
        external_url: item.externalUrl || null,
        live_url: item.liveUrl || null,
        repo_url: item.repoUrl || null,
        video_url: item.videoUrl || null,
        start_date: item.startDate ?? null,
        end_date: item.endDate ?? null,
        is_ongoing: Boolean(item.isOngoing),
        skills: item.skills ?? [],
        completed_month: item.completedMonth ?? null,
        completed_year: item.completedYear ?? null,
        client_name: item.clientName ?? null,
        client_display_confirmed: item.clientDisplayConfirmed ?? false,
        visibility: item.visibility ?? 'only_me',
        is_featured: Boolean(item.isFeatured),
        sort_order: item.sortOrder ?? 0,
        updated_at: now,
      };

      if (this.isTestMode) {
        const table = this.persistentStore.getTable<SeekerPortfolioItemRow>('seeker_portfolio_items');
        const existing = table[projectId];
        if (!existing || existing.profile_id !== profile.id || existing.deleted_at) {
          return null;
        }
        const updated: SeekerPortfolioItemRow = { ...existing, ...patch };
        this.persistentStore.setRow('seeker_portfolio_items', projectId, updated);
        return updated;
      }

      const { data, error } = await this.untypedTable('seeker_portfolio_items')
        .update(patch)
        .eq('id', projectId)
        .eq('profile_id', profile.id)
        .is('deleted_at', null)
        .select('*')
        .maybeSingle();

      if (error) {
        this.mapSeekerProjectDbError(error);
      }
      return (data as unknown as SeekerPortfolioItemRow) || null;
    });
  }

  async deleteSeekerProject(userId: string, projectId: string): Promise<boolean> {
    const profile = await this.findSeekerProfileByUserId(userId);
    if (!profile) return false;

    const now = new Date().toISOString();

    if (this.isTestMode) {
      const table = this.persistentStore.getTable<SeekerPortfolioItemRow>('seeker_portfolio_items');
      const existing = table[projectId];
      if (!existing || existing.profile_id !== profile.id || existing.deleted_at) {
        return false;
      }
      this.persistentStore.setRow('seeker_portfolio_items', projectId, {
        ...existing,
        deleted_at: now,
        updated_at: now,
      });
      return true;
    }

    const { data, error } = await this.untypedTable('seeker_portfolio_items')
      .update({ deleted_at: now, updated_at: now })
      .eq('id', projectId)
      .eq('profile_id', profile.id)
      .is('deleted_at', null)
      .select('id');

    if (error) {
      throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
    }
    return Array.isArray(data) && data.length > 0;
  }

  async restoreSeekerProject(
    userId: string,
    projectId: string,
  ): Promise<{ row: SeekerPortfolioItemRow; unfeaturedOnRestore: boolean } | null> {
    const profile = await this.findSeekerProfileByUserId(userId);
    if (!profile) return null;

    return this.withProfileLock(profile.id, async () => {
      const now = new Date().toISOString();
      let existing: SeekerPortfolioItemRow | null = null;

      if (this.isTestMode) {
        const table = this.persistentStore.getTable<SeekerPortfolioItemRow>('seeker_portfolio_items');
        const found = table[projectId];
        if (!found || found.profile_id !== profile.id || !found.deleted_at) {
          return null;
        }
        existing = found;
      } else {
        const { data, error } = await this.untypedTable('seeker_portfolio_items')
          .select('*')
          .eq('id', projectId)
          .eq('profile_id', profile.id)
          .not('deleted_at', 'is', null)
          .maybeSingle();
        if (error) {
          throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
        }
        existing = (data as unknown as SeekerPortfolioItemRow) || null;
      }

      if (!existing) return null;

      let unfeaturedOnRestore = false;
      let nextFeatured = Boolean(existing.is_featured);
      if (nextFeatured) {
        const activeFeatured = await this.countActiveFeaturedProjects(profile.id, projectId);
        if (activeFeatured >= MAX_FEATURED_PROJECTS) {
          nextFeatured = false;
          unfeaturedOnRestore = true;
        }
      }

      if (this.isTestMode) {
        const restored: SeekerPortfolioItemRow = {
          ...existing,
          deleted_at: null,
          is_featured: nextFeatured,
          updated_at: now,
        };
        this.persistentStore.setRow('seeker_portfolio_items', projectId, restored);
        return { row: restored, unfeaturedOnRestore };
      }

      const { data, error } = await this.untypedTable('seeker_portfolio_items')
        .update({ deleted_at: null, is_featured: nextFeatured, updated_at: now })
        .eq('id', projectId)
        .eq('profile_id', profile.id)
        .not('deleted_at', 'is', null)
        .select('*')
        .maybeSingle();

      if (error) {
        this.mapSeekerProjectDbError(error);
      }
      if (!data) return null;
      return { row: data as unknown as SeekerPortfolioItemRow, unfeaturedOnRestore };
    });
  }

  async listSeekerSocialPosts(userId: string): Promise<SeekerSocialPostRow[]> {
    const profile = await this.findSeekerProfileByUserId(userId);
    if (!profile) return [];

    if (!this.isTestMode) {
      try {
        const { data, error } = await this.untypedTable('seeker_social_posts')
          .select('*')
          .eq('profile_id', profile.id)
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: false });
        if (error) {
          throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
        }
        return (data as unknown as SeekerSocialPostRow[]) || [];
      } catch (err) {
        if (isStrictEnv() || err instanceof InternalServerErrorException) {
          throw err instanceof InternalServerErrorException
            ? err
            : new InternalServerErrorException('DATABASE_ERROR');
        }
      }
    }

    const rows = this.persistentStore.getTable<SeekerSocialPostRow>('seeker_social_posts');
    return Object.values(rows)
      .filter((row) => row.profile_id === profile.id)
      .sort((a, b) => a.sort_order - b.sort_order);
  }

  async createSeekerSocialPost(userId: string, post: SocialPostItem): Promise<SeekerSocialPostRow | null> {
    const profile = await this.findSeekerProfileByUserId(userId);
    if (!profile) return null;

    const now = new Date().toISOString();
    const row: SeekerSocialPostRow = {
      id: post.id,
      profile_id: profile.id,
      platform: post.platform,
      url: post.url,
      title: post.title ?? null,
      sort_order: post.sortOrder ?? 0,
      created_at: now,
      updated_at: now,
    };

    if (this.isTestMode) {
      this.persistentStore.setRow('seeker_social_posts', row.id, row);
      return row;
    }

    const { data, error } = await this.untypedTable('seeker_social_posts')
      .insert(row)
      .select('*')
      .maybeSingle();

    if (error) {
      throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
    }
    return (data as unknown as SeekerSocialPostRow) || row;
  }

  async deleteSeekerSocialPost(userId: string, postId: string): Promise<boolean> {
    const profile = await this.findSeekerProfileByUserId(userId);
    if (!profile) return false;

    if (this.isTestMode) {
      const table = this.persistentStore.getTable<SeekerSocialPostRow>('seeker_social_posts');
      const existing = table[postId];
      if (!existing || existing.profile_id !== profile.id) {
        return false;
      }
      delete table[postId];
      return true;
    }

    const { data, error } = await this.untypedTable('seeker_social_posts')
      .delete()
      .eq('id', postId)
      .eq('profile_id', profile.id)
      .select('id');

    if (error) {
      throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
    }
    return Array.isArray(data) && data.length > 0;
  }

  async getPublicPortfolioByHandle(handle: string): Promise<PublicPortfolioSourceRecord | null> {
    const normalized = handle.trim().toLowerCase();
    if (!normalized) return null;

    type RawPublicProfile = {
      id: string;
      handle: string;
      visibility: string;
      full_name: string;
      photo_url?: string | null;
      cover_url?: string | null;
      headline?: string | null;
      employment_type?: string | null;
      work_mode?: string | null;
      notice_period?: string | null;
      social_links?: Record<string, unknown> | null;
      city?: string | null;
      state?: string | null;
      availability?: AvailabilityStatus | null;
      indexable?: boolean | null;
      bio?: string | null;
      skills?: string[] | null;
      experiences?: Array<Record<string, unknown>> | null;
      educations?: Array<Record<string, unknown>> | null;
      certifications?: Array<Record<string, unknown>> | null;
      institution?: string | null;
      aadhaar_verified?: boolean | null;
      public_sections?: PublicSectionsConfig | null;
    };

    let raw: RawPublicProfile | null = null;
    let portfolioItems: SeekerPortfolioItemRow[] = [];
    let socialPosts: SeekerSocialPostRow[] = [];

    if (!this.isTestMode) {
      try {
        // Gate public portfolio visibility via approved projection view (enforces u.status = 'active')
        const { data: viewRow, error: viewError } = await this.supabase
          .from('public_seeker_portfolios_v')
          .select('handle')
          .eq('handle', normalized)
          .maybeSingle();
        if (viewError) {
          throw new InternalServerErrorException(`DATABASE_ERROR: ${viewError.message}`);
        }
        if (!viewRow) return null;

        const { data, error } = await this.untypedTable('job_seeker_profiles')
          .select(
            'id, handle, visibility, full_name, photo_url, cover_url, headline, employment_type, work_mode, notice_period, social_links, city, state, availability, indexable, bio, skills, experiences, educations, certifications, institution, aadhaar_verified, public_sections',
          )
          .eq('handle', normalized)
          .eq('visibility', 'public')
          .maybeSingle();
        if (error) {
          throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
        }
        if (!data) return null;
        raw = data as unknown as RawPublicProfile;

        const [projectsRes, postsRes] = await Promise.all([
          this.untypedTable('seeker_portfolio_items')
            .select('*')
            .eq('profile_id', raw.id)
            .is('deleted_at', null)
            .order('is_featured', { ascending: false })
            .order('sort_order', { ascending: true })
            .order('created_at', { ascending: false }),
          this.untypedTable('seeker_social_posts')
            .select('*')
            .eq('profile_id', raw.id)
            .order('sort_order', { ascending: true })
            .order('created_at', { ascending: false }),
        ]);

        if (projectsRes.error) {
          throw new InternalServerErrorException(`DATABASE_ERROR: ${projectsRes.error.message}`);
        }
        if (postsRes.error) {
          throw new InternalServerErrorException(`DATABASE_ERROR: ${postsRes.error.message}`);
        }
        portfolioItems = (projectsRes.data as unknown as SeekerPortfolioItemRow[]) || [];
        socialPosts = (postsRes.data as unknown as SeekerSocialPostRow[]) || [];
      } catch (err) {
        if (isStrictEnv() || err instanceof InternalServerErrorException) {
          throw err instanceof InternalServerErrorException
            ? err
            : new InternalServerErrorException('DATABASE_ERROR');
        }
      }
    } else {
      const profiles = this.persistentStore.getTable<RawPublicProfile>('job_seeker_profiles');
      const matched = Object.values(profiles).find(
        (p) => p.handle?.toLowerCase() === normalized && p.visibility === 'public',
      );
      if (!matched) return null;
      raw = matched;

      const itemsTable = this.persistentStore.getTable<SeekerPortfolioItemRow>('seeker_portfolio_items');
      portfolioItems = Object.values(itemsTable)
        .filter((r) => r.profile_id === matched.id && !r.deleted_at)
        .sort((a, b) => Number(b.is_featured) - Number(a.is_featured) || a.sort_order - b.sort_order);

      const postsTable = this.persistentStore.getTable<SeekerSocialPostRow>('seeker_social_posts');
      socialPosts = Object.values(postsTable)
        .filter((r) => r.profile_id === matched.id)
        .sort((a, b) => a.sort_order - b.sort_order);
    }

    if (!raw || raw.visibility !== 'public' || raw.handle?.toLowerCase() !== normalized) {
      return null;
    }

    return {
      user_id: (raw as { user_id?: string | null }).user_id ?? null,
      handle: raw.handle.toLowerCase(),
      full_name: raw.full_name,
      photo_url: raw.photo_url ?? null,
      cover_url: raw.cover_url ?? null,
      headline: raw.headline ?? null,
      employment_type: raw.employment_type ?? null,
      work_mode: raw.work_mode ?? null,
      notice_period: raw.notice_period ?? null,
      social_links: raw.social_links ?? null,
      city: raw.city ?? null,
      state: raw.state ?? null,
      availability: raw.availability ?? 'open',
      indexable: Boolean(raw.indexable),
      bio: raw.bio ?? null,
      skills: raw.skills ?? [],
      experiences: raw.experiences ?? [],
      educations: raw.educations ?? [],
      certifications: raw.certifications ?? [],
      institution_name: raw.institution ?? null,
      is_verified: Boolean(raw.aadhaar_verified),
      public_sections: raw.public_sections ?? DEFAULT_PUBLIC_SECTIONS,
      portfolio_items: portfolioItems,
      social_posts: socialPosts,
    };
  }

  // ==========================================
  // Sponsored-Student Workspace (INT-01, AUTH-05)
  // ==========================================
  private findTestStudentScope(profileId: string, ownerId?: string) {
    const profiles = this.persistentStore.getTable<JobSeekerProfileRow>('job_seeker_profiles');
    const student = profiles[profileId];
    if (!student || student.seeker_type !== 'student' || !student.institution_id || !student.sponsorship_id) {
      return null;
    }
    const institutions = this.persistentStore.getTable<InstitutionProfileRow>('institution_profiles');
    const inst = institutions[student.institution_id];
    if (!inst) return null;
    if (ownerId && inst.user_id !== ownerId) return null;
    const grants = this.persistentStore.getTable<InstitutionSponsorshipRow>('institution_sponsorships');
    const grant = grants[student.sponsorship_id];
    if (!grant || grant.institution_id !== inst.id || grant.status !== 'active') return null;
    if (new Date(grant.expires_at).getTime() <= Date.now()) return null;
    return { student, inst, grantId: grant.id, ownerId: inst.user_id };
  }

  async findInstitutionStudentApplications(
    actorId: string,
    profileId: string,
  ): Promise<InstitutionStudentApplication[] | null> {
    if (this.isTestMode) {
      const scope = this.findTestStudentScope(profileId, actorId);
      if (!scope) return null;
      const apps = this.persistentStore.getTable<{
        id: string;
        applicant_id: string;
        job_id: string;
        status: string;
        created_at: string;
      }>('applications');
      const jobs = this.persistentStore.getTable<{ id: string; title: string }>('jobs');
      return Object.values(apps)
        .filter((a) => a.applicant_id === scope.student.user_id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id))
        .slice(0, 50)
        .map((a) => ({
          id: a.id,
          jobTitle: jobs[a.job_id]?.title ?? null,
          status: a.status,
        }));
    }
    if (!isUuid(actorId) || !isUuid(profileId)) return null;
    const { data, error } = await this.supabase.rpc('read_institution_student_applications', {
      p_actor_id: actorId,
      p_profile_id: profileId,
    });
    if (error) {
      throw new InternalServerErrorException({ code: 'INSTITUTION_STUDENT_ACTIVITY_UNAVAILABLE' });
    }
    const row = Array.isArray(data) ? data[0] : null;
    if (!row) return null;
    return (Array.isArray(row.applications) ? row.applications : []) as unknown as InstitutionStudentApplication[];
  }

  async findInstitutionStudentResume(
    actorId: string,
    profileId: string,
  ): Promise<{
    name: string | null;
    qualification: string | null;
    city: string | null;
    skills: string[] | null;
    experience_years: number | null;
  } | null> {
    if (this.isTestMode) {
      const student = this.findTestStudentScope(profileId, actorId)?.student;
      if (!student) return null;
      return {
        name: student.full_name,
        qualification: student.qualification ?? null,
        city: student.city ?? null,
        skills: student.skills,
        experience_years: student.experience_years ?? null,
      };
    }
    if (!isUuid(actorId) || !isUuid(profileId)) return null;
    const { data, error } = await this.supabase.rpc('read_institution_student_resume', {
      p_actor_id: actorId,
      p_profile_id: profileId,
    });
    if (error) {
      throw new InternalServerErrorException({ code: 'INSTITUTION_STUDENT_RESUME_UNAVAILABLE' });
    }
    const row = Array.isArray(data) ? data[0] : null;
    return row ?? null;
  }

  async findInstitutionStudentMessages(
    actorId: string,
    profileId?: string,
  ): Promise<InstitutionStudentMessage[] | null> {
    if (this.isTestMode) {
      const profiles = this.persistentStore.getTable<JobSeekerProfileRow>('job_seeker_profiles');
      const targetId =
        profileId ?? Object.values(profiles).find((s) => s.user_id === actorId)?.id;
      const scope = targetId
        ? this.findTestStudentScope(targetId, profileId ? actorId : undefined)
        : null;
      if (!scope) return null;
      const rows = this.persistentStore.getTable<
        InstitutionStudentMessage & { profileId: string; ownerId: string; grantId: string }
      >('institution_student_messages');
      return Object.values(rows)
        .filter(
          (m) =>
            m.profileId === scope.student.id &&
            m.ownerId === scope.ownerId &&
            m.grantId === scope.grantId,
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))
        .slice(0, 50)
        .map(({ id, body, createdAt }) => ({ id, body, createdAt }));
    }
    if (!isUuid(actorId) || (profileId && !isUuid(profileId))) return null;
    const { data, error } = await this.supabase.rpc('read_institution_student_messages', {
      p_actor_id: actorId,
      ...(profileId ? { p_profile_id: profileId } : {}),
    });
    if (error) {
      throw new InternalServerErrorException({ code: 'INSTITUTION_MESSAGES_UNAVAILABLE' });
    }
    const row = Array.isArray(data) ? data[0] : null;
    if (!row) return null;
    return (Array.isArray(row.messages) ? row.messages : []) as unknown as InstitutionStudentMessage[];
  }

  async sendInstitutionStudentMessage(
    actorId: string,
    profileId: string,
    body: string,
  ): Promise<InstitutionStudentMessage | null> {
    if (this.isTestMode) {
      const scope = this.findTestStudentScope(profileId, actorId);
      if (!scope) return null;
      const message: InstitutionStudentMessage = {
        id: randomUUID(),
        body: body.trim(),
        createdAt: new Date().toISOString(),
      };
      this.persistentStore.setRow('institution_student_messages', message.id, {
        ...message,
        profileId,
        ownerId: actorId,
        grantId: scope.grantId,
      });
      return message;
    }
    if (!isUuid(actorId) || !isUuid(profileId)) return null;
    const { data, error } = await this.supabase.rpc('send_institution_student_message', {
      p_actor_id: actorId,
      p_profile_id: profileId,
      p_body: body,
    });
    if (error) {
      throw new InternalServerErrorException({ code: 'INSTITUTION_MESSAGES_UNAVAILABLE' });
    }
    const row = Array.isArray(data) ? data[0] : null;
    return row ? { id: row.id, body: row.body, createdAt: row.createdAt } : null;
  }
}
