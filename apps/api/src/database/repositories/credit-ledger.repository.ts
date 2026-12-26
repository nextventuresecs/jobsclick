import { Injectable, Inject, BadRequestException, ConflictException, ForbiddenException, InternalServerErrorException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { SupabaseClient } from '@supabase/supabase-js';
import type { Database, CreditLedgerRow } from '@indian-job-portal/database';
import { SUPABASE_CLIENT, PersistentDatabaseStore } from '../supabase.provider.js';
import {
  type AuthorizationContext,
  requireAuthorizationContext,
  isPlatformAdminContext,
} from '../../auth/authorization-context.js';

@Injectable()
export class CreditLedgerRepository {
  private persistentStore = PersistentDatabaseStore.getInstance();

  constructor(@Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient<Database>) {}

  async append(record: CreditLedgerRow): Promise<CreditLedgerRow> {
    this.persistentStore.setRow('credit_ledgers', record.id, record);

    const { error } = await this.supabase.from('credit_ledgers').insert({
      id: record.id,
      user_id: record.user_id,
      amount: record.amount,
      reason: record.reason,
      actor_id: record.actor_id ?? null,
      idempotency_key: record.idempotency_key ?? null,
      created_at: record.created_at,
    });

    if (error) {
      if (error.code === '23505') {
        throw new ConflictException({
          statusCode: 409,
          code: 'UNIQUE_VIOLATION',
          message: 'Credit ledger entry already exists',
        });
      }
      throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
    }

    return record;
  }

  async findByUserIdempotencyKey(userId: string, idempotencyKey: string): Promise<CreditLedgerRow | null> {
    const { data, error } = await this.supabase
      .from('credit_ledgers')
      .select('*')
      .eq('user_id', userId)
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();

    if (error) {
      throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
    }
    return (data as unknown as CreditLedgerRow) || null;
  }

  async findByUserId(userId: string): Promise<CreditLedgerRow[]> {
    const { data, error } = await this.supabase
      .from('credit_ledgers')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
    }
    return (data as unknown as CreditLedgerRow[]) || [];
  }

  async findByUserIdScoped(ctx: AuthorizationContext, userId: string): Promise<CreditLedgerRow[]> {
    const verified = requireAuthorizationContext(ctx);
    if (!isPlatformAdminContext(verified) && verified.actorId !== userId) {
      throw new BadRequestException('Cross-user credit ledger query denied');
    }
    return this.findByUserId(userId);
  }

  // Hard Invariant #7 & WAL-01: Balance is dynamically calculated from ledger entries via PostgreSQL aggregate (STF-10)
  async calculateBalance(userId: string): Promise<{ balance: number; creditsAdded: number; creditsUsed: number }> {
    const { data, error } = await (this.supabase.rpc as unknown as (
      fn: string,
      args: Record<string, unknown>,
    ) => Promise<{
      data: number | string | null;
      error: { message: string } | null;
    }>)('rpc_get_balance', { p_user_id: userId });

    if (error) {
      throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
    }

    const bal = Number(data ?? 0);

    const { data: rows } = await this.supabase
      .from('credit_ledgers')
      .select('amount')
      .eq('user_id', userId);

    let creditsAdded = 0;
    let creditsUsed = 0;
    if (rows && Array.isArray(rows)) {
      for (const r of rows) {
        const amt = Number((r as { amount: number }).amount);
        if (amt > 0) creditsAdded += amt;
        else if (amt < 0) creditsUsed += Math.abs(amt);
      }
    }

    return {
      balance: bal,
      creditsAdded,
      creditsUsed,
    };
  }

  // Ensure starter credits are granted idempotently into the unique partial index
  async ensureStarterCredits(userId: string): Promise<void> {
    const { data: existing } = await this.supabase
      .from('credit_ledgers')
      .select('id')
      .eq('user_id', userId)
      .in('reason', ['starter', 'starter_credit'])
      .maybeSingle();

    if (existing) {
      return;
    }

    const { error } = await this.supabase.from('credit_ledgers').insert({
      id: randomUUID(),
      user_id: userId,
      amount: 10,
      reason: 'starter_credit',
      source: 'system',
    });

    if (error && !error.message.includes('duplicate key') && error.code !== '23505') {
      throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
    }
  }

  async submitPaidApplication(applicationId: string, applicantId: string, jobId: string): Promise<string> {
    const { data, error } = await this.supabase.rpc('rpc_submit_paid_application', {
      p_application_id: applicationId,
      p_applicant_id: applicantId,
      p_job_id: jobId,
    });
    if (error?.message === 'INSUFFICIENT_CREDITS') {
      throw new BadRequestException({
        code: 'INSUFFICIENT_CREDITS',
        message: 'Insufficient credits. Please recharge your credit wallet to continue applying.',
      });
    }
    if (error?.message === 'JOB_NOT_ACTIVE') {
      throw new BadRequestException({ code: 'JOB_NOT_ACTIVE', message: 'Job is no longer active' });
    }
    if (error?.message === 'APPLICATION_FORBIDDEN') {
      throw new ForbiddenException({ code: 'APPLICATION_FORBIDDEN' });
    }
    if (error?.code === '23505') {
      throw new BadRequestException({ code: 'APPLICATION_ALREADY_SUBMITTED', message: 'You have already applied to this job' });
    }
    if (error || !data) {
      throw new ServiceUnavailableException({ code: 'APPLICATION_CREATE_FAILED' });
    }
    return data;
  }

  // WAL-02 & Hard Invariant #7: Atomic job application credit deduction with TOCTOU lock
  async deductApplicationCreditAtomically(params: {
    applicantId: string;
    jobId: string;
    jobTitle?: string;
    cost?: number;
    isSponsored?: boolean;
  }): Promise<{ success: boolean; remainingBalance: number; isSponsored: boolean }> {
    const { data, error } = await (this.supabase.rpc as unknown as (
      fn: string,
      args: Record<string, unknown>,
    ) => Promise<{ data: unknown; error: { message: string } | null }>)(
      'rpc_charge_application',
      {
        p_applicant_id: params.applicantId,
        p_job_id: params.jobId,
      },
    );

    if (error) {
      if (error.message.includes('INSUFFICIENT_CREDITS')) {
        throw new BadRequestException({
          statusCode: 400,
          code: 'INSUFFICIENT_CREDITS',
          message: 'Insufficient credits. Please recharge your credit wallet to continue applying.',
        });
      }
      throw new BadRequestException(error.message);
    }

    const res = data as { charged: boolean; sponsored: boolean; balance: number | string };
    return {
      success: true,
      remainingBalance: Number(res.balance),
      isSponsored: res.sponsored,
    };
  }

  // Atomic employer candidate contact unlock (WAL-04, Invariant #7)
  async unlockContactAtomically(params: {
    employerId: string;
    seekerId: string;
    cost: number;
  }): Promise<{ success: boolean; cost: number; remainingBalance: number; seekerId: string }> {
    const { data, error } = await (this.supabase.rpc as unknown as (
      fn: string,
      args: Record<string, unknown>,
    ) => Promise<{ data: unknown; error: { message: string } | null }>)(
      'unlock_contact_with_ledger',
      {
        p_employer_id: params.employerId,
        p_seeker_id: params.seekerId,
        p_cost: params.cost,
      },
    );

    if (error) {
      if (error.message.includes('CONTACT_ALREADY_UNLOCKED')) {
        throw new ConflictException({
          statusCode: 409,
          code: 'CONTACT_ALREADY_UNLOCKED',
          message: 'Candidate contact is already unlocked.',
        });
      }
      if (error.message.includes('INSUFFICIENT_CREDITS')) {
        throw new BadRequestException({
          statusCode: 400,
          code: 'INSUFFICIENT_CREDITS',
          message: 'Insufficient credits to unlock candidate contact. Please recharge your wallet.',
        });
      }
      throw new BadRequestException(error.message);
    }

    const res = data as {
      success: boolean;
      cost: number;
      remaining_balance: number;
      seeker_id: string;
    };
    return {
      success: res.success,
      cost: res.cost,
      remainingBalance: res.remaining_balance,
      seekerId: res.seeker_id,
    };
  }

  // Single atomic path for featuring a job: ownership check + dedup + debit + is_featured + audit log
  async featureJobAtomically(params: {
    employerId: string;
    jobId: string;
    durationDays: number;
    cost: number;
  }): Promise<{ success: boolean; cost: number; remainingBalance: number; featuredUntil: string }> {
    const { data, error } = await (this.supabase.rpc as unknown as (
      fn: string,
      args: Record<string, unknown>,
    ) => Promise<{ data: unknown; error: { message: string } | null }>)(
      'promote_job_with_ledger',
      {
        p_user_id: params.employerId,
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
      if (error.message.includes('FORBIDDEN_PROMOTION')) {
        throw new ForbiddenException({
          statusCode: 403,
          code: 'FORBIDDEN_PROMOTION',
          message: 'You are not allowed to feature another employer job.',
        });
      }
      if (error.message.includes('JOB_NOT_FOUND')) {
        throw new NotFoundException({
          statusCode: 404,
          code: 'JOB_NOT_FOUND',
          message: 'Job not found.',
        });
      }
      if (error.message.includes('INSUFFICIENT_CREDITS')) {
        throw new BadRequestException({
          statusCode: 400,
          code: 'INSUFFICIENT_CREDITS',
          message: 'Insufficient credits to feature this job.',
        });
      }
      throw new BadRequestException(error.message);
    }

    const res = data as {
      success: boolean;
      cost: number;
      remaining_balance: number;
      featured_until: string;
    };
    return {
      success: res.success,
      cost: Number(res.cost),
      remainingBalance: Number(res.remaining_balance),
      featuredUntil: res.featured_until,
    };
  }

  // Server-authoritative credit action cost lookup (WAL-04)
  async getActionCost(action: string): Promise<number> {
    const key = action.trim().toLowerCase();
    const client = this.supabase as unknown as {
      from: (table: string) => {
        select: (cols: string) => {
          eq: (col: string, val: string) => {
            maybeSingle: () => Promise<{ data: { cost?: number } | null; error: { message: string } | null }>;
          };
        };
      };
    };
    const { data, error } = await client
      .from('credit_action_costs')
      .select('cost')
      .eq('action', key)
      .maybeSingle();

    if (error) {
      throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
    }

    const dbCost = data?.cost;
    if (typeof dbCost !== 'number' || !Number.isInteger(dbCost) || dbCost <= 0) {
      throw new BadRequestException({
        statusCode: 400,
        code: 'ACTION_COST_NOT_CONFIGURED',
        message: `Credit cost is not configured for action: ${key}`,
      });
    }

    return dbCost;
  }

  async setActionCost(action: string, cost: number): Promise<void> {
    const key = action.trim().toLowerCase();
    const client = this.supabase as unknown as {
      from: (table: string) => {
        upsert: (
          row: { action: string; cost: number },
          opts?: { onConflict?: string },
        ) => Promise<{ error: { message: string } | null }>;
      };
    };
    const { error } = await client
      .from('credit_action_costs')
      .upsert({ action: key, cost }, { onConflict: 'action' });

    if (error) {
      throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
    }
  }

  async getAllActionCosts(): Promise<Record<string, number>> {
    const client = this.supabase as unknown as {
      from: (table: string) => {
        select: (cols: string) => Promise<{
          data: Array<{ action: string; cost: number }> | null;
          error: { message: string } | null;
        }>;
      };
    };
    const { data, error } = await client
      .from('credit_action_costs')
      .select('action, cost');

    if (error) {
      throw new InternalServerErrorException(`DATABASE_ERROR: ${error.message}`);
    }

    const result: Record<string, number> = {};
    for (const row of data || []) {
      result[row.action] = Number(row.cost);
    }
    return result;
  }

  // Atomic Credit Deduction preventing TOCTOU Overdrafts (Hard Invariant #7)
  // Executes inside a single Postgres transaction guarded by per-user pg_advisory_xact_lock.
  async atomicDeduct(
    userId: string,
    amountToDeduct: number,
    reason: string,
    actorId?: string,
    idempotencyKey?: string,
  ): Promise<{ success: boolean; remainingBalance: number; row: CreditLedgerRow; alreadyApplied?: boolean }> {
    if (amountToDeduct <= 0) {
      throw new BadRequestException('Deduction amount must be strictly positive');
    }

    const effectiveActor = actorId ?? userId;
    const rpcArgs: Record<string, unknown> = {
      p_user_id: userId,
      p_amount: amountToDeduct,
      p_reason: reason,
      p_actor_id: effectiveActor,
    };
    if (idempotencyKey !== undefined) {
      rpcArgs['p_idempotency_key'] = idempotencyKey;
    }

    const { data, error } = await (this.supabase.rpc as unknown as (
      fn: string,
      args: Record<string, unknown>,
    ) => Promise<{ data: unknown; error: { message: string } | null }>)(
      'rpc_deduct_credits',
      rpcArgs,
    );

    if (error) {
      if (error.message.includes('INSUFFICIENT_CREDITS')) {
        throw new BadRequestException({
          statusCode: 400,
          code: 'INSUFFICIENT_CREDITS',
          message: 'Insufficient credits. Please recharge your credit wallet to continue applying.',
        });
      }
      throw new BadRequestException(error.message);
    }

    const res = data as {
      success: boolean;
      already_applied?: boolean;
      remaining_balance: number;
      entry_id: string;
    };

    const row: CreditLedgerRow = {
      id: res.entry_id,
      user_id: userId,
      amount: -amountToDeduct,
      reason,
      actor_id: effectiveActor,
      created_at: new Date().toISOString(),
    };

    return {
      success: res.success,
      alreadyApplied: res.already_applied,
      remainingBalance: Number(res.remaining_balance),
      row,
    };
  }

  // Hard Invariant #7: Ledger entries are immutable (no UPDATE or DELETE)
  async update(_id: string, _updates: Partial<CreditLedgerRow>): Promise<never> {
    throw new BadRequestException('Credit ledger entries are immutable and cannot be updated or deleted');
  }

  async delete(_id: string): Promise<never> {
    throw new BadRequestException('Credit ledger entries are immutable and cannot be updated or deleted');
  }
}
