import {
  Injectable,
  Inject,
  Optional,
  Logger,
  BadRequestException,
  ConflictException,
  NotFoundException,
  ForbiddenException,
  InternalServerErrorException,
} from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { generatePublicSlug, isTestEnv, isStrictEnv } from '@indian-job-portal/validation';
import type { Database, JobRow, JobAlertRow, AlertDeliveryRow, CreditLedgerRow, PromoteJobRpcResult, SearchJobsRpcResult } from '@indian-job-portal/database';
import { SUPABASE_CLIENT, PersistentDatabaseStore } from '../supabase.provider.js';
import {
  type AuthorizationContext,
  requireAuthorizationContext,
  requirePermission,
  assertTenantMatchOrAdmin,
} from '../../auth/authorization-context.js';

export interface JobFilterParams {
  keyword?: string;
  city?: string;
  category?: string;
  employmentType?: string;
  experienceLevel?: string;
  postedDays?: string;
  minPay?: number;
  companyId?: string;
  limit?: number;
  offset?: number;
}

/**
 * T2: strips PostgREST filter grammar (`,()*\\{}"`) and ILIKE wildcards (`%_`) so user
 * input is matched literally and cannot add filters to `.or()` / `.ilike()`.
 */
export function toLiteralSearchTerm(input: string): string {
  return input.replace(/[,()*\\%_{}"]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100);
}
/** Escapes ILIKE wildcards so the value matches literally. */
export function escapeLikeLiteral(input: string): string {
  return input.replace(/[\\%_]/g, (c) => `\\${c}`);
}
@Injectable()
export class JobRepository {
  private readonly logger = new Logger(JobRepository.name);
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

  async create(job: JobRow): Promise<JobRow> {
    if (!job.public_slug) {
      job.public_slug = generatePublicSlug();
    }
    if (this.isTestMode) {
      this.persistentStore.setRow('jobs', job.id, job);
      return job;
    }

    try {
      const { error } = await this.supabase.from('jobs').insert(job);
      if (error) {
        this.logger.error(`Failed to insert job ${job.id} into Supabase: ${error.message}`, error.details);
        throw new InternalServerErrorException('DATABASE_ERROR');
      }
    } catch (err) {
      if (err instanceof InternalServerErrorException) throw err;
      this.logger.error(`Supabase insertion error for job ${job.id}`, err);
      throw new InternalServerErrorException('DATABASE_ERROR');
    }

    return job;
  }

  async findById(id: string): Promise<JobRow | null> {
    if (!this.isTestMode) {
      try {
        const { data, error } = await this.supabase.from('jobs').select('*').eq('id', id).maybeSingle();
        if (error) {
          this.logger.error(`Error fetching job ${id} from Supabase: ${error.message}`);
          throw new InternalServerErrorException('DATABASE_ERROR');
        }
        return (data as JobRow) || null;
      } catch (err) {
        if (err instanceof InternalServerErrorException) throw err;
        this.logger.error(`Supabase lookup failed for job ${id}`, err);
        throw new InternalServerErrorException('DATABASE_ERROR');
      }
    }
    const jobs = this.persistentStore.getTable<JobRow>('jobs');
    return jobs[id] || null;
  }

  async findApplicationJobs(ids: readonly string[]) {
    const unique = [...new Set(ids)];
    const jobs = new Map<string, Pick<JobRow, 'title' | 'employer_id' | 'public_slug'>>();
    for (let i = 0; i < unique.length; i += 100) {
      const batch = unique.slice(i, i + 100);
      if (this.isTestMode) {
        const store = this.persistentStore.getTable<JobRow>('jobs');
        for (const id of batch) if (store[id]) jobs.set(id, store[id]);
        continue;
      }
      const { data, error } = await this.supabase.from('jobs').select('id,title,employer_id,public_slug').in('id', batch);
      if (error) throw new InternalServerErrorException('DATABASE_ERROR');
      for (const job of data ?? []) jobs.set(job.id, job);
    }
    return jobs;
  }

  async findByPublicSlug(slug: string): Promise<JobRow | null> {
    if (!this.isTestMode) {
      try {
        const { data, error } = await this.supabase.from('jobs').select('*').eq('public_slug', slug).maybeSingle();
        if (error) {
          this.logger.error(`Error fetching job by slug ${slug} from Supabase: ${error.message}`);
          throw new InternalServerErrorException('DATABASE_ERROR');
        }
        return (data as JobRow) || null;
      } catch (err) {
        if (err instanceof InternalServerErrorException) throw err;
        this.logger.error(`Supabase lookup failed for job slug ${slug}`, err);
        throw new InternalServerErrorException('DATABASE_ERROR');
      }
    }
    const jobs = this.persistentStore.getTable<JobRow>('jobs');
    return Object.values(jobs).find((j) => j.public_slug === slug) || null;
  }

  async findByEmployerId(employerId: string): Promise<JobRow[]> {
    if (!this.isTestMode) {
      try {
        const { data, error } = await this.supabase
          .from('jobs')
          .select('*')
          .eq('employer_id', employerId)
          .order('created_at', { ascending: false });
        if (error) {
          this.logger.error(`Error fetching jobs for employer ${employerId} from Supabase: ${error.message}`);
          throw new InternalServerErrorException('DATABASE_ERROR');
        }
        return (data as JobRow[]) || [];
      } catch (err) {
        if (err instanceof InternalServerErrorException) throw err;
        this.logger.error(`Supabase lookup failed for employer jobs ${employerId}`, err);
        throw new InternalServerErrorException('DATABASE_ERROR');
      }
    }
    const jobs = this.persistentStore.getTable<JobRow>('jobs');
    return Object.values(jobs)
      .filter((j) => j.employer_id === employerId)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }

  async findMany(rawFilters: JobFilterParams): Promise<{ jobs: JobRow[]; total: number }> {
    const filters: JobFilterParams = {
      ...rawFilters,
      keyword: rawFilters.keyword ? toLiteralSearchTerm(rawFilters.keyword) || undefined : undefined,
      city: rawFilters.city ? rawFilters.city.trim().slice(0, 100) || undefined : undefined,
    };
    
    const offset = filters.offset ?? 0;
    const limit = filters.limit ?? 20;

    if (!this.isTestMode) {
      try {
        // 1. Primary path: Postgres Stored Procedure for FTS ranking & multi-page ordering.
        // Use the scoped query below for filters that the FTS function cannot apply.
        if (!filters.employmentType && !filters.companyId && !filters.experienceLevel && !filters.postedDays) {
          const { data: rpcData, error: rpcError } = await (this.supabase.rpc as unknown as (
            fn: string,
            args: Record<string, unknown>,
          ) => Promise<{ data: unknown; error: { message: string } | null }>)(
            'search_jobs',
            {
              p_keyword: filters.keyword || null,
              p_city: filters.city || null,
              p_category: filters.category || null,
              p_min_pay: filters.minPay ?? null,
              p_limit: limit,
              p_offset: offset,
            },
          );

          if (!rpcError && Array.isArray(rpcData)) {
            const rpcRows = rpcData as SearchJobsRpcResult[];
            const rows: (JobRow & { company_slug?: string })[] = rpcRows.map((r) => ({
              id: '',
              public_slug: r.slug,
              employer_id: '',
              title: r.title,
              description: r.description,
              category: r.category as JobRow['category'],
              employment_type: r.employment_type ?? undefined,
              experience_level: r.experience_level ?? undefined,
              city: r.city,
              district: r.district ?? undefined,
              state: r.state ?? undefined,
              min_pay: r.min_pay ?? undefined,
              max_pay: r.max_pay ?? undefined,
              openings: r.openings,
              skills: r.skills ?? [],
              requirements: r.requirements ?? [],
              is_active: r.is_active,
              is_featured: r.is_featured ?? false,
              featured_until: r.featured_until ?? null,
              source: 'direct',
              created_by: '',
              updated_by: '',
              created_at: r.created_at,
              updated_at: r.updated_at,
              company_slug: r.company_slug ?? undefined,
            }));
            const total = rpcRows.length > 0 ? Number(rpcRows[0]!.total_count ?? rpcRows.length) : 0;
            return { jobs: rows, total };
          }
        }

        // 2. PostgREST fallback: Enforce ORDER BY before range slicing (eliminates inverted pagination)
        let query = this.supabase.from('jobs').select('*', { count: 'exact' }).eq('is_active', true);
        if (filters.city) {
          query = query.ilike('city', escapeLikeLiteral(filters.city));
        }
        if (filters.category) {
          query = query.eq('category', filters.category);
        }
        if (filters.experienceLevel) query = query.eq('experience_level', filters.experienceLevel);
        if (filters.postedDays) {
          const cutoff = new Date(Date.now() - Number(filters.postedDays) * 86400000);
          query = query.gte('created_at', cutoff.toISOString());
        }
        if (filters.employmentType) {
          query = query.eq('employment_type', filters.employmentType);
        }
        if (filters.minPay !== undefined) {
          query = query.gte('max_pay', filters.minPay);
        }
        if (filters.companyId) {
          query = query.eq('employer_id', filters.companyId);
        }
        if (filters.keyword) {
          query = query.or(
            `title.ilike.%${filters.keyword}%,description.ilike.%${filters.keyword}%,skills.cs.{${filters.keyword}}`,
          );
        }
        query = query
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .range(offset, offset + limit - 1);

        const { data, count, error } = await query;
        if (error) {
          this.logger.error(`Error executing findMany query: ${error.message}`, error.details);
          throw new InternalServerErrorException('DATABASE_ERROR');
        }
        return { jobs: (data as JobRow[]) || [], total: count ?? (data?.length || 0) };
      } catch (err) {
        if (err instanceof InternalServerErrorException) throw err;
        this.logger.error('Supabase query error in findMany', err);
        throw new InternalServerErrorException('DATABASE_ERROR');
      }
    }

    const jobsMap = this.persistentStore.getTable<JobRow>('jobs');
    let list = Object.values(jobsMap).filter((j) => j.is_active);

    if (filters.keyword) {
      const kw = filters.keyword.toLowerCase();
      list = list.filter(
        (j) =>
          Boolean(j.title?.toLowerCase().includes(kw)) ||
          Boolean(j.description?.toLowerCase().includes(kw)) ||
          Boolean(j.skills && j.skills.some((s) => s?.toLowerCase().includes(kw))),
      );
    }

    if (filters.city) {
      list = list.filter((j) => Boolean(j.city && j.city.toLowerCase() === filters.city!.toLowerCase()));
    }

    if (filters.category) {
      list = list.filter((j) => j.category === filters.category);
    }

    if (filters.experienceLevel) list = list.filter(j => j.experience_level === filters.experienceLevel);
    if (filters.postedDays) {
      const cutoff = Date.now() - Number(filters.postedDays) * 86400000;
      list = list.filter(j => Date.parse(j.created_at) >= cutoff);
    }
    if (filters.employmentType) {
      list = list.filter((j) => j.employment_type === filters.employmentType);
    }

    if (filters.minPay !== undefined) {
      list = list.filter((j) => (j.max_pay ?? 0) >= filters.minPay!);
    }
    if (filters.companyId) {
      list = list.filter((j) => j.employer_id === filters.companyId);
    }

    const total = list.length;
    const now = new Date();
    list.sort((a, b) => {
      const aFeatured = Boolean(a.is_featured && a.featured_until && new Date(a.featured_until).getTime() > now.getTime());
      const bFeatured = Boolean(b.is_featured && b.featured_until && new Date(b.featured_until).getTime() > now.getTime());
      if (aFeatured !== bFeatured) return aFeatured ? -1 : 1;
      const aCreated = new Date(a.created_at).getTime();
      const bCreated = new Date(b.created_at).getTime();
      if (bCreated !== aCreated) return bCreated - aCreated;
      return a.id.localeCompare(b.id);
    });
    const paginated = list.slice(offset, offset + limit);

    return { jobs: paginated, total };
  }

  async update(id: string, updates: Partial<JobRow>): Promise<JobRow | null> {
    const existing = await this.findById(id);
    if (!existing) return null;

    const updated: JobRow = {
      ...existing,
      ...updates,
      updated_at: new Date().toISOString(),
    };

    if (this.isTestMode) {
      this.persistentStore.setRow('jobs', id, updated);
      return updated;
    }

    try {
      const { error } = await this.supabase.from('jobs').update(updates).eq('id', id);
      if (error) {
        this.logger.error(`Failed to update job ${id} in Supabase: ${error.message}`, error.details);
        throw new InternalServerErrorException(`Failed to update job: ${error.message}`);
      }
    } catch (err) {
      if (err instanceof InternalServerErrorException) throw err;
      this.logger.error(`Supabase update error for job ${id}`, err);
      throw new InternalServerErrorException('Database failure while updating job');
    }

    return updated;
  }

  async softDelete(id: string): Promise<boolean> {
    const existing = await this.findById(id);
    if (!existing) return false;

    await this.update(id, { is_active: false });
    return true;
  }

  async findByIdForTenant(ctx: AuthorizationContext, id: string): Promise<JobRow | null> {
    const verified = requireAuthorizationContext(ctx);
    requirePermission(verified, 'jobs:read');
    const existing = await this.findById(id);
    if (!existing) return null;
    assertTenantMatchOrAdmin(verified, existing.employer_id);
    return existing;
  }

  async updateForTenant(ctx: AuthorizationContext, id: string, updates: Partial<JobRow>): Promise<JobRow | null> {
    const verified = requireAuthorizationContext(ctx);
    requirePermission(verified, 'jobs:write');
    const existing = await this.findById(id);
    if (!existing) return null;
    assertTenantMatchOrAdmin(verified, existing.employer_id);

    const updated: JobRow = {
      ...existing,
      ...updates,
      updated_at: new Date().toISOString(),
    };

    if (this.isTestMode) {
      this.persistentStore.setRow('jobs', id, updated);
      return updated;
    }

    let query = this.supabase.from('jobs').update(updates).eq('id', id);
    if (verified.role !== 'admin') {
      query = query.eq('employer_id', verified.tenant.id);
    }

    const { error } = await query;
    if (error) {
      this.logger.error(`Failed to update scoped job ${id} in Supabase: ${error.message}`, error.details);
      throw new InternalServerErrorException(`Failed to update job: ${error.message}`);
    }

    return updated;
  }

  async softDeleteForTenant(ctx: AuthorizationContext, id: string): Promise<boolean> {
    const res = await this.updateForTenant(ctx, id, { is_active: false });
    return Boolean(res);
  }

  async promoteJobAtomically(params: {
    userId: string;
    jobId: string;
    durationDays: number;
    cost: number;
    userRole?: string;
  }): Promise<{
    job: JobRow;
    cost: number;
    remainingBalance: number;
    featuredUntil: string;
  }> {
    if (!this.isTestMode) {
      try {
        const { data, error } = await (this.supabase.rpc as unknown as (
          fn: string,
          args: Record<string, unknown>,
        ) => Promise<{ data: unknown; error: { message: string } | null }>)(
          'promote_job_with_ledger',
          {
            p_user_id: params.userId,
            p_job_id: params.jobId,
            p_duration_days: params.durationDays,
            p_cost: params.cost,
          },
        );

        if (error) {
          if (error.message.includes('JOB_ALREADY_FEATURED')) {
            throw new ConflictException({
              statusCode: 409,
              code: 'JOB_ALREADY_FEATURED',
              message: 'This job is already featured.',
            });
          }
          if (error.message.includes('JOB_NOT_ACTIVE')) {
            throw new ConflictException({
              statusCode: 409,
              code: 'JOB_NOT_ACTIVE',
              message: 'Only active jobs can be promoted.',
            });
          }
          if (error.message.includes('JOB_EXPIRED')) {
            throw new ConflictException({
              statusCode: 409,
              code: 'JOB_EXPIRED',
              message: 'Expired jobs cannot be promoted.',
            });
          }
          if (error.message.includes('PROMOTION_EXCEEDS_EXPIRY')) {
            throw new ConflictException({
              statusCode: 409,
              code: 'PROMOTION_EXCEEDS_EXPIRY',
              message: 'Promotion duration exceeds the job expiry date.',
            });
          }
          if (error.message.includes('PRICE_MISMATCH')) {
            throw new ConflictException({
              statusCode: 409,
              code: 'PRICE_MISMATCH',
              message: 'Promotion price changed. Please refresh and try again.',
            });
          }
          if (error.message.includes('ACTION_COST_NOT_CONFIGURED')) {
            throw new BadRequestException({
              statusCode: 400,
              code: 'ACTION_COST_NOT_CONFIGURED',
              message: 'Promotion cost is not configured.',
            });
          }
          if (error.message.includes('INVALID_DURATION')) {
            throw new BadRequestException({
              statusCode: 400,
              code: 'INVALID_DURATION',
              message: 'Promotion duration must be 7, 14, or 30 days.',
            });
          }
          if (error.message.includes('INSUFFICIENT_CREDITS')) {
            throw new BadRequestException({
              statusCode: 400,
              code: 'INSUFFICIENT_CREDITS',
              message: error.message,
            });
          }
          if (error.message.includes('JOB_NOT_FOUND')) {
            throw new NotFoundException({ statusCode: 404, code: 'JOB_NOT_FOUND', message: 'Job not found' });
          }
          if (error.message.includes('FORBIDDEN_PROMOTION')) {
            throw new ForbiddenException({ statusCode: 403, code: 'FORBIDDEN_PROMOTION', message: 'You can only promote your own jobs' });
          }
          throw new InternalServerErrorException(error.message);
        }

        const rpcResult = data as PromoteJobRpcResult;

        const updatedJob = await this.findById(params.jobId);
        return {
          job: updatedJob!,
          cost: rpcResult.cost,
          remainingBalance: rpcResult.remaining_balance,
          featuredUntil: rpcResult.featured_until,
        };
      } catch (err) {
        if (
          err instanceof BadRequestException ||
          err instanceof NotFoundException ||
          err instanceof ForbiddenException
        ) {
          throw err;
        }
        throw err;
      }
    }

    // Atomic execution with concurrency lock for local/test store (WAL-01 & Hard Invariant #7)
    return this.persistentStore.withLock(`wallet_${params.userId}`, async () => {
      // 1. Validate job existence & ownership first (Security / Authorization Guard)
      const job = await this.findById(params.jobId);
      if (!job) {
        throw new NotFoundException({ statusCode: 404, code: 'JOB_NOT_FOUND', message: 'Job not found' });
      }

      const isOwner = job.employer_id === params.userId;
      const isAdmin = params.userRole === 'admin' || params.userRole === 'msme_admin';
      if (!isOwner && !isAdmin) {
        throw new ForbiddenException({ statusCode: 403, code: 'FORBIDDEN_PROMOTION', message: 'You can only promote your own jobs' });
      }

      // 2. Calculate dynamic balance directly from immutable credit_ledgers
      const ledgers = Object.values(
        this.persistentStore.getTable<CreditLedgerRow>('credit_ledgers'),
      ).filter((entry) => entry.user_id === params.userId);

      let currentBalance = ledgers.reduce((acc, entry) => acc + entry.amount, 0);
      if (currentBalance < params.cost) {
        try {
          const { data: dbLedgers } = await this.supabase
            .from('credit_ledgers')
            .select('*')
            .eq('user_id', params.userId);
          if (dbLedgers && dbLedgers.length > 0) {
            for (const row of dbLedgers as unknown as CreditLedgerRow[]) {
              this.persistentStore.setRow('credit_ledgers', row.id, row);
            }
            const synced = Object.values(
              this.persistentStore.getTable<CreditLedgerRow>('credit_ledgers'),
            ).filter((entry) => entry.user_id === params.userId);
            currentBalance = synced.reduce((acc, entry) => acc + entry.amount, 0);
          }
        } catch {
          // Fall through
        }
      }

      if (currentBalance < params.cost) {
        throw new BadRequestException({
          statusCode: 400,
          code: 'INSUFFICIENT_CREDITS',
          message: `Insufficient credits. Featuring this job for ${params.durationDays} days requires ${params.cost} credits, but current balance is ${currentBalance}.`,
        });
      }

      // 3. Monotonic expiry calculation (stacks cleanly onto future expiry if currently active)
      const now = new Date();
      const currentExpiry =
        job.featured_until && new Date(job.featured_until).getTime() > now.getTime()
          ? new Date(job.featured_until)
          : now;
      const newFeaturedUntil = new Date(
        currentExpiry.getTime() + params.durationDays * 24 * 60 * 60 * 1000,
      ).toISOString();

      // 4. Atomic staging with rollback guarantee
      const ledgerId = randomUUID();
      const ledgerRow: CreditLedgerRow = {
        id: ledgerId,
        user_id: params.userId,
        amount: -params.cost,
        reason: `Featured job promotion: ${params.jobId} (${params.durationDays} days)`,
        actor_id: params.userId,
        created_at: new Date().toISOString(),
      };

      this.persistentStore.setRow('credit_ledgers', ledgerId, ledgerRow);

      try {
        const updatedJob = await this.update(params.jobId, {
          is_featured: true,
          featured_until: newFeaturedUntil,
        });

        if (!updatedJob) {
          throw new InternalServerErrorException({ statusCode: 500, code: 'JOB_PROMOTION_UPDATE_FAILED', message: 'Failed to update job promotion state' });
        }

        try {
          await this.supabase.from('credit_ledgers').insert({
            id: ledgerRow.id,
            user_id: ledgerRow.user_id,
            amount: ledgerRow.amount,
            reason: ledgerRow.reason,
            actor_id: ledgerRow.actor_id ?? null,
            created_at: ledgerRow.created_at,
          });
        } catch {
          // Fallback for mock/test runs without database connection
        }

        return {
          job: updatedJob,
          cost: params.cost,
          remainingBalance: currentBalance - params.cost,
          featuredUntil: newFeaturedUntil,
        };
      } catch (err) {
        // Rollback staged ledger debit immediately on failure
        this.persistentStore.deleteRow('credit_ledgers', ledgerId);
        throw err;
      }
    });
  }

  async createAlert(data: {
    id?: string;
    userId: string;
    title: string;
    filters: Record<string, unknown>;
    frequency?: 'daily' | 'weekly';
  }): Promise<JobAlertRow> {
    const alertId = data.id || randomUUID();
    const now = new Date().toISOString();
    const record: JobAlertRow = {
      id: alertId,
      user_id: data.userId,
      title: data.title,
      filters: data.filters,
      frequency: data.frequency || 'daily',
      is_active: true,
      created_at: now,
      updated_at: now,
    };
    if (this.isTestMode) {
      this.persistentStore.setRow('job_alerts', alertId, record);
      return record;
    }

    try {
      const { error } = await this.supabase.from('job_alerts').insert(record);
      if (error) {
        this.logger.error(`Failed to insert job alert ${alertId} in Supabase: ${error.message}`, error.details);
        throw new InternalServerErrorException(`Failed to save job alert: ${error.message}`);
      }
    } catch (err) {
      if (err instanceof InternalServerErrorException) throw err;
      this.logger.error(`Supabase insert error for job alert ${alertId}`, err);
      throw new InternalServerErrorException('Database failure while creating job alert');
    }

    return record;
  }

  async findAlertsByUserId(userId: string): Promise<JobAlertRow[]> {
    if (!this.isTestMode) {
      try {
        const { data, error } = await this.supabase
          .from('job_alerts')
          .select('*')
          .eq('user_id', userId)
          .eq('is_active', true)
          .order('created_at', { ascending: false });
        if (error) {
          this.logger.error(`Error fetching alerts for user ${userId}: ${error.message}`);
          throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
        }
        return (data as JobAlertRow[]) || [];
      } catch (err) {
        if (isStrictEnv() || err instanceof InternalServerErrorException) {
          throw err instanceof InternalServerErrorException ? err : new InternalServerErrorException('DATABASE_ERROR');
        }
      }
    }
    const alerts = this.persistentStore.getTable<JobAlertRow>('job_alerts');
    return Object.values(alerts).filter((a) => a.user_id === userId && a.is_active);
  }

  async findActiveAlerts(): Promise<JobAlertRow[]> {
    if (!this.isTestMode) {
      try {
        const { data, error } = await this.supabase
          .from('job_alerts')
          .select('*')
          .eq('is_active', true);
        if (error) {
          this.logger.error(`Error fetching active alerts: ${error.message}`);
          throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
        }
        return (data as JobAlertRow[]) || [];
      } catch (err) {
        if (isStrictEnv() || err instanceof InternalServerErrorException) {
          throw err instanceof InternalServerErrorException ? err : new InternalServerErrorException('DATABASE_ERROR');
        }
      }
    }
    const alerts = this.persistentStore.getTable<JobAlertRow>('job_alerts');
    return Object.values(alerts).filter((a) => a.is_active);
  }

  async hasJobBeenDelivered(userId: string, jobId: string): Promise<boolean> {
    if (!this.isTestMode) {
      try {
        const { data, error } = await this.supabase
          .from('alert_deliveries')
          .select('id')
          .eq('user_id', userId)
          .eq('job_id', jobId)
          .maybeSingle();
        if (error) {
          this.logger.error(`Error checking delivery for user ${userId} job ${jobId}: ${error.message}`);
          throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
        }
        return Boolean(data);
      } catch (err) {
        if (isStrictEnv() || err instanceof InternalServerErrorException) {
          throw err instanceof InternalServerErrorException ? err : new InternalServerErrorException('DATABASE_ERROR');
        }
      }
    }
    const deliveries = this.persistentStore.getTable<AlertDeliveryRow>('alert_deliveries');
    return Object.values(deliveries).some((d) => d.user_id === userId && d.job_id === jobId);
  }

  async recordDelivery(alertId: string, userId: string, jobId: string): Promise<AlertDeliveryRow> {
    const deliveryId = randomUUID();
    const record: AlertDeliveryRow = {
      id: deliveryId,
      alert_id: alertId,
      user_id: userId,
      job_id: jobId,
      delivered_at: new Date().toISOString(),
    };
    if (this.isTestMode) {
      this.persistentStore.setRow('alert_deliveries', deliveryId, record);
      return record;
    }

    try {
      const { error } = await this.supabase.from('alert_deliveries').insert(record);
      if (error) {
        this.logger.error(`Failed to insert alert delivery ${deliveryId} in Supabase: ${error.message}`, error.details);
        throw new InternalServerErrorException(`Failed to record delivery: ${error.message}`);
      }
    } catch (err) {
      if (err instanceof InternalServerErrorException) throw err;
      this.logger.error(`Supabase insert error for alert delivery ${deliveryId}`, err);
      throw new InternalServerErrorException('Database failure while recording alert delivery');
    }

    return record;
  }

  async findRecentlyCreatedJobs(since: Date): Promise<JobRow[]> {
    if (!this.isTestMode) {
      try {
        const { data, error } = await this.supabase
          .from('jobs')
          .select('*')
          .eq('is_active', true)
          .gte('created_at', since.toISOString())
          .order('created_at', { ascending: false });
        if (error) {
          this.logger.error(`Error fetching recent jobs: ${error.message}`);
          throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
        }
        return (data as JobRow[]) || [];
      } catch (err) {
        if (isStrictEnv() || err instanceof InternalServerErrorException) {
          throw err instanceof InternalServerErrorException ? err : new InternalServerErrorException('DATABASE_ERROR');
        }
      }
    }
    const jobsMap = this.persistentStore.getTable<JobRow>('jobs');
    const jobs = Object.values(jobsMap).filter(
      (j) => j.is_active && new Date(j.created_at).getTime() >= since.getTime(),
    );
    return jobs;
  }
}
