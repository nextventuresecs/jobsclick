import { Injectable, BadRequestException, ConflictException, Inject } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { CreditLedgerRow } from '@indian-job-portal/database';
import { CreditLedgerRepository } from '../database/repositories/credit-ledger.repository.js';
import { AuditLogRepository } from '../database/repositories/audit-log.repository.js';

export interface WalletTransactionInput {
  userId: string;
  amount: number;
  reason: string;
  actorId?: string | null;
  idempotencyKey?: string | null;
}

export interface DynamicBalanceResult {
  balance: number;
  creditsAdded: number;
  creditsUsed: number;
}

@Injectable()
export class WalletService {
  // Configurable action costs (WAL-04)
  private actionCosts = new Map<string, number>([
    ['JOB_APPLICATION', 1],
    ['UNLOCK_CANDIDATE_CONTACT', 5],
    ['FEATURE_JOB', 10],
  ]);

  constructor(
    @Inject(CreditLedgerRepository)
    private readonly creditLedgerRepository: CreditLedgerRepository,
    @Inject(AuditLogRepository)
    private readonly auditLogRepository: AuditLogRepository,
  ) {}

  // WAL-01 & Hard Invariant #7: Calculate dynamic balance directly from immutable ledger
  async getBalance(userId: string): Promise<DynamicBalanceResult> {
    return this.creditLedgerRepository.calculateBalance(userId);
  }

  // Retrieve user transaction history
  async getLedger(userId: string): Promise<CreditLedgerRow[]> {
    return this.creditLedgerRepository.findByUserId(userId);
  }

  // Append new ledger transaction (Strictly append-only)
  // Negative amounts (debits) are ALWAYS routed through the atomic per-user locked RPC.
  async recordTransaction(input: WalletTransactionInput): Promise<CreditLedgerRow> {
    const actorId = input.actorId ?? input.userId;
    const idempotencyKey = (input.idempotencyKey ?? '').trim() || undefined;

    if (input.amount < 0) {
      const deducted = await this.creditLedgerRepository.atomicDeduct(
        input.userId,
        Math.abs(input.amount),
        input.reason,
        actorId,
        idempotencyKey,
      );

      // Hard Invariant #6: Append to persistent audit logs for all credit changes
      try {
        await this.auditLogRepository.append({
          id: randomUUID(),
          actor_id: actorId,
          action: 'CREDIT_WALLET_DEDUCTED',
          meta: {
            targetUserId: input.userId,
            amount: input.amount,
            reason: input.reason,
            ledgerEntryId: deducted.row.id,
          },
          created_at: deducted.row.created_at,
        });
      } catch {
        // Audit log non-blocking fallback
      }

      return deducted.row;
    }

    if (idempotencyKey) {
      const existing = await this.creditLedgerRepository.findByUserIdempotencyKey(
        input.userId,
        idempotencyKey,
      );
      if (existing) {
        if (existing.amount !== input.amount || existing.reason !== input.reason) {
          throw new ConflictException({
            statusCode: 409,
            code: 'IDEMPOTENCY_KEY_CONFLICT',
            message: 'Idempotency key was already used for a different grant payload',
          });
        }
        return existing;
      }
    }

    const now = new Date().toISOString();
    const id = randomUUID();

    const row: CreditLedgerRow = {
      id,
      user_id: input.userId,
      amount: input.amount,
      reason: input.reason,
      actor_id: actorId,
      idempotency_key: idempotencyKey ?? null,
      created_at: now,
    };

    try {
      await this.creditLedgerRepository.append(row);
    } catch (err) {
      if (idempotencyKey && err instanceof ConflictException) {
        const existing = await this.creditLedgerRepository.findByUserIdempotencyKey(
          input.userId,
          idempotencyKey,
        );
        if (existing) {
          if (existing.amount !== input.amount || existing.reason !== input.reason) {
            throw new ConflictException({
              statusCode: 409,
              code: 'IDEMPOTENCY_KEY_CONFLICT',
              message: 'Idempotency key was already used for a different grant payload',
            });
          }
          return existing;
        }
      }
      throw err;
    }

    // Hard Invariant #6: Append to persistent audit logs for all credit changes
    try {
      await this.auditLogRepository.append({
        id: randomUUID(),
        actor_id: actorId,
        action: 'CREDIT_WALLET_GRANTED',
        meta: {
          targetUserId: input.userId,
          amount: input.amount,
          reason: input.reason,
          ledgerEntryId: id,
        },
        created_at: now,
      });
    } catch {
      // Audit log non-blocking fallback
    }

    return row;
  }

  // WAL-02: Auto-grant 10 free job applications to job seekers upon account creation
  async grantStarterCredits(userId: string, actorId?: string): Promise<CreditLedgerRow> {
    return this.recordTransaction({
      userId,
      amount: 10,
      reason: 'Starter grant: 10 free job applications (WAL-02)',
      actorId: actorId ?? userId,
    });
  }

  // Ensure starter credits are granted if not already done (single insert on conflict do nothing)
  async ensureStarterCredits(userId: string): Promise<void> {
    await this.creditLedgerRepository.ensureStarterCredits(userId);
  }

  async submitPaidApplication(applicationId: string, applicantId: string, jobId: string): Promise<string> {
    return this.creditLedgerRepository.submitPaidApplication(applicationId, applicantId, jobId);
  }

  // Deduct 1 credit for job application; 11th application prompts for recharge
  // Sponsored students receive unlimited applications without consuming individual wallet balance (WAL-05)
  // Atomic execution eliminates TOCTOU balance races (Hard Invariant #7)
  async deductForJobApplication(
    applicantId: string,
    jobId: string,
    jobTitle?: string,
  ): Promise<{ success: boolean; remainingBalance: number; isSponsored?: boolean }> {
    // Ensure starter credits exist if candidate is fresh
    await this.ensureStarterCredits(applicantId);

    const result = await this.creditLedgerRepository.deductApplicationCreditAtomically({
      applicantId,
      jobId,
      jobTitle,
    });

    return {
      success: result.success,
      remainingBalance: result.remainingBalance,
      isSponsored: result.isSponsored,
    };
  }

  // Employer unlocks candidate contact details (WAL-04, Invariant #7)
  // Always resolves cost server-side from credit_action_costs DB table.
  async unlockCandidateContact(
    employerId: string,
    seekerId: string,
  ): Promise<{ success: boolean; cost: number; remainingBalance: number; seekerId: string }> {
    const cost = await this.creditLedgerRepository.getActionCost('unlock_candidate_contact');
    return this.creditLedgerRepository.unlockContactAtomically({
      employerId,
      seekerId,
      cost,
    });
  }

  // Employer features a job posting (single atomic path via promote_job_with_ledger)
  // Always resolves cost server-side from credit_action_costs DB table.
  async featureJob(
    employerId: string,
    jobId: string,
    durationDays: 7 | 14 | 30 = 7,
  ): Promise<{ success: boolean; cost: number; remainingBalance: number; jobId: string; featuredUntil: string }> {
    const cost = await this.creditLedgerRepository.getActionCost(`feature_job_${durationDays}d`);

    const result = await this.creditLedgerRepository.featureJobAtomically({
      employerId,
      jobId,
      durationDays,
      cost,
    });

    return {
      success: true,
      cost: result.cost,
      remainingBalance: result.remainingBalance,
      jobId,
      featuredUntil: result.featuredUntil,
    };
  }

  // Grant credits (e.g. admin top-up or recharge)
  async grantCredits(
    userId: string,
    amount: number,
    reason: string,
    actorId?: string,
  ): Promise<CreditLedgerRow> {
    if (amount <= 0) {
      throw new BadRequestException('Credit amount must be greater than 0');
    }

    return this.recordTransaction({
      userId,
      amount,
      reason,
      actorId: actorId ?? userId,
    });
  }

  // Deduct credits for featuring a job (Hard Invariant #7 & PRD JOB-05)
  // Uses atomic per-user locked RPC (never read-check-insert).
  async deductForFeaturedPromotion(
    employerId: string,
    jobId: string,
    durationDays: 7 | 14 | 30,
    cost: number,
  ): Promise<{ success: boolean; cost: number; remainingBalance: number }> {
    const result = await this.creditLedgerRepository.atomicDeduct(
      employerId,
      cost,
      `Featured job promotion: ${jobId} (${durationDays} days)`,
      employerId,
    );

    return {
      success: result.success,
      cost,
      remainingBalance: result.remainingBalance,
    };
  }

  // WAL-04: Admin-configurable action costs persisted in public.credit_action_costs
  async getActionCost(action: string): Promise<number> {
    return this.creditLedgerRepository.getActionCost(action);
  }

  async setActionCost(action: string, cost: number, actorId?: string): Promise<void> {
    if (cost < 0) {
      throw new BadRequestException('Cost must be greater than or equal to 0');
    }
    const key = action.trim().toLowerCase();
    await this.creditLedgerRepository.setActionCost(key, cost);
    this.actionCosts.set(key.toUpperCase(), cost);

    // Hard Invariant #6: Append immutable audit log entry for cost changes
    await this.auditLogRepository.append({
      id: randomUUID(),
      actor_id: actorId ?? null,
      action: 'ADMIN_COST_UPDATED',
      meta: { action: key, cost },
      created_at: new Date().toISOString(),
    });
  }

  async getAllActionCosts(): Promise<Record<string, number>> {
    return this.creditLedgerRepository.getAllActionCosts();
  }
}
