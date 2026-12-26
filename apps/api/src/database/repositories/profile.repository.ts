import { Injectable, Inject, Optional, InternalServerErrorException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { SupabaseClient } from '@supabase/supabase-js';
import { generatePublicSlug, isTestEnv, isStrictEnv, isUuid } from '@indian-job-portal/validation';
import type { InstitutionStudentMessage } from '@indian-job-portal/validation';
import type {
  Database,
  JobSeekerProfileRow,
  BusinessProfileRow,
  InstitutionProfileRow,
  InstitutionSponsorshipRow,
  UserRow,
  ApplicationRow,
  JobRow,
} from '@indian-job-portal/database';
import { SUPABASE_CLIENT, PersistentDatabaseStore } from '../supabase.provider.js';
import {
  type AuthorizationContext,
  requireAuthorizationContext,
  assertTenantMatchOrAdmin,
} from '../../auth/authorization-context.js';

type StoredInstitutionMessage = InstitutionStudentMessage & { ownerId: string; profileId: string; grantId: string };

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

  async findStudentsByInstitution(institutionId: string, sponsorshipId?: string): Promise<JobSeekerProfileRow[]> {
    const profiles = this.persistentStore.getTable<JobSeekerProfileRow>('job_seeker_profiles');
    const local = Object.values(profiles).filter((p) =>
      p.institution_id === institutionId && (!sponsorshipId || p.sponsorship_id === sponsorshipId),
    );

    if (this.supabase) {
      try {
        const query = this.supabase
          .from('job_seeker_profiles')
          .select('*')
          .eq('institution_id', institutionId);
        if (sponsorshipId) query.eq('sponsorship_id', sponsorshipId);
        const { data, error } = await query;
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
    const grant = await this.findActiveSponsorshipByInstitutionId(institutionId);
    if (!grant) return [];

    if (this.isTestMode) {
      const users = this.persistentStore.getTable<UserRow>('users');
      const profiles = this.persistentStore.getTable<JobSeekerProfileRow>('job_seeker_profiles');
      return Object.values(profiles).filter((profile) =>
        profile.institution_id === institutionId &&
        profile.sponsorship_id === grant.id &&
        users[profile.user_id]?.role === 'job_seeker' &&
        users[profile.user_id]?.status === 'active',
      );
    }

    const { data, error } = await this.supabase
      .from('job_seeker_profiles')
      .select('*, users!job_seeker_profiles_user_id_fkey!inner(status, role)')
      .eq('institution_id', institutionId)
      .eq('sponsorship_id', grant.id)
      .eq('users.role', 'job_seeker')
      .eq('users.status', 'active');
    if (error) throw new InternalServerErrorException({ code: 'INSTITUTION_ROSTER_UNAVAILABLE' });
    return (data ?? []).map(({ users: _account, ...profile }) => profile);
  }

  async findPendingInstitutionRoster(ctx: AuthorizationContext, institutionId: string) {
    assertTenantMatchOrAdmin(requireAuthorizationContext(ctx), institutionId);
    const status = 'invited' as const;
    if (this.isTestMode) {
      const users = this.persistentStore.getTable<UserRow>('users');
      const profiles = this.persistentStore.getTable<JobSeekerProfileRow>('job_seeker_profiles');
      return Object.values(profiles).filter((profile) =>
        profile.institution_id === institutionId &&
        users[profile.user_id]?.role === 'job_seeker' && users[profile.user_id]?.status === status,
      ).map((profile) => ({ id: profile.id, name: profile.full_name, status }));
    }
    const { data, error } = await this.supabase.from('job_seeker_profiles')
      .select('id, full_name, users!job_seeker_profiles_user_id_fkey!inner(status, role)')
      .eq('institution_id', institutionId).eq('users.status', status).eq('users.role', 'job_seeker');
    if (error) throw new InternalServerErrorException({ code: 'INSTITUTION_ROSTER_UNAVAILABLE' });
    return (data ?? []).map((profile) => ({ id: profile.id, name: profile.full_name, status }));
  }

  private findTestStudentScope(profileId: string, ownerId?: string) {
      const users = this.persistentStore.getTable<UserRow>('users');
      const student = this.persistentStore.getTable<JobSeekerProfileRow>('job_seeker_profiles')[profileId];
      if (!student?.institution_id || student.seeker_type !== 'student') return null;
      const institution = this.persistentStore.getTable<InstitutionProfileRow>('institution_profiles')[student.institution_id];
      if (!institution || (ownerId && ownerId !== institution.user_id)) return null;
      const actor = users[institution.user_id];
      if (!actor || !['institution', 'intermediary'].includes(actor.role) || actor.status !== 'active') return null;
      const account = users[student.user_id];
      const grants = this.persistentStore.getTable<InstitutionSponsorshipRow>('institution_sponsorships');
      const grant = student.sponsorship_id ? grants[student.sponsorship_id] : undefined;
      if (account?.role !== 'job_seeker' || account.status !== 'active' || grant?.institution_id !== institution.id ||
          grant.status !== 'active' || new Date(grant.expires_at).getTime() <= Date.now()) return null;
      return { student, ownerId: institution.user_id, grantId: grant.id };
  }

  async findInstitutionStudentApplications(actorId: string, profileId: string) {
    if (this.isTestMode) {
      const scope = this.findTestStudentScope(profileId, actorId);
      if (!scope) return null;
      const jobs = this.persistentStore.getTable<JobRow>('jobs');
      return Object.values(this.persistentStore.getTable<ApplicationRow>('applications'))
        .filter((row) => row.applicant_id === scope.student.user_id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id))
        .slice(0, 50)
        .map((row) => ({ id: row.id, jobTitle: jobs[row.job_id]?.title ?? null, status: row.status }));
    }
    if (!isUuid(actorId) || !isUuid(profileId)) return null;
    const { data, error } = await this.supabase.rpc('read_institution_student_applications', {
      p_actor_id: actorId, p_profile_id: profileId,
    });
    if (error) throw new InternalServerErrorException({ code: 'INSTITUTION_STUDENT_ACTIVITY_UNAVAILABLE' });
    return data?.[0]?.applications ?? null;
  }

  async findInstitutionStudentResume(actorId: string, profileId: string) {
    if (this.isTestMode) {
      const student = this.findTestStudentScope(profileId, actorId)?.student;
      return student ? { name: student.full_name, qualification: student.qualification ?? null,
        city: student.city ?? null, skills: student.skills, experience_years: student.experience_years ?? null } : null;
    }
    if (!isUuid(actorId) || !isUuid(profileId)) return null;
    const { data, error } = await this.supabase.rpc('read_institution_student_resume', {
      p_actor_id: actorId, p_profile_id: profileId,
    });
    if (error) throw new InternalServerErrorException({ code: 'INSTITUTION_STUDENT_RESUME_UNAVAILABLE' });
    return data?.[0] ?? null;
  }

  async findInstitutionStudentMessages(actorId: string, profileId?: string): Promise<InstitutionStudentMessage[] | null> {
    if (this.isTestMode) {
      const id = profileId ?? Object.values(this.persistentStore.getTable<JobSeekerProfileRow>('job_seeker_profiles'))
        .find((student) => student.user_id === actorId)?.id;
      const scope = id ? this.findTestStudentScope(id, profileId ? actorId : undefined) : null;
      if (!scope) return null;
      return Object.values(this.persistentStore.getTable<StoredInstitutionMessage>('institution_student_messages'))
        .filter((message) => message.profileId === id && message.grantId === scope.grantId && message.ownerId === scope.ownerId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))
        .slice(0, 50)
        .map(({ id: messageId, body, createdAt }) => ({ id: messageId, body, createdAt }));
    }
    if (!isUuid(actorId) || (profileId && !isUuid(profileId))) return null;
    const { data, error } = await this.supabase.rpc('read_institution_student_messages', {
      p_actor_id: actorId, ...(profileId ? { p_profile_id: profileId } : {}),
    });
    if (error) throw new InternalServerErrorException({ code: 'INSTITUTION_MESSAGES_UNAVAILABLE' });
    return data?.[0]?.messages ?? null;
  }

  async sendInstitutionStudentMessage(actorId: string, profileId: string, body: string): Promise<InstitutionStudentMessage | null> {
    if (this.isTestMode) {
      const scope = this.findTestStudentScope(profileId, actorId);
      if (!scope) return null;
      const message = { id: randomUUID(), body, createdAt: new Date().toISOString() };
      this.persistentStore.setRow('institution_student_messages', message.id, {
        ...message, profileId, ownerId: actorId, grantId: scope.grantId,
      });
      return message;
    }
    if (!isUuid(actorId) || !isUuid(profileId)) return null;
    const { data, error } = await this.supabase.rpc('send_institution_student_message', {
      p_actor_id: actorId, p_profile_id: profileId, p_body: body,
    });
    if (error) throw new InternalServerErrorException({ code: 'INSTITUTION_MESSAGES_UNAVAILABLE' });
    return data?.[0] ?? null;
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
      this.persistentStore.setRow('business_profiles', profile.id, profile);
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
