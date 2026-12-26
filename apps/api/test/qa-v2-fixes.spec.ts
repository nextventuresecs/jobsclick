import { describe, it, expect, vi } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { unlockContactSchema, featureJobSchema } from '@indian-job-portal/validation';
import { ProfilesService } from '../src/profiles/profiles.service.js';
import { WalletService } from '../src/wallet/wallet.service.js';
import { CreditLedgerRepository } from '../src/database/repositories/credit-ledger.repository.js';

describe('QA v2 Fixes (TDD)', () => {
  describe('Fix 1: Private seeker profiles return 404 to non-owners', () => {
    const baseProfile = {
      id: '44444444-4444-4444-8444-444444444108',
      user_id: '11111111-1111-4111-8111-111111111108',
      public_slug: 'abc123def456',
      full_name: 'Private Seeker',
      skills: ['Driving'],
      city: 'Bhopal',
      district: 'Bhopal',
      seeker_type: 'individual',
      visibility: 'private',
    };

    const makeService = (profile: Record<string, unknown> | null) =>
      new ProfilesService(
        {
          findSeekerProfileByPublicSlug: vi.fn().mockResolvedValue(profile),
        } as never,
      );

    it('throws NotFoundException (404) when anonymous viewer fetches a private profile', async () => {
      const svc = makeService(baseProfile);
      await expect(svc.getSeekerProfilePublic('abc123def456')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('throws NotFoundException (404) when another user fetches a private profile', async () => {
      const svc = makeService(baseProfile);
      await expect(
        svc.getSeekerProfilePublic('abc123def456', '99999999-9999-4999-8999-999999999999'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('allows the owner to view their own private profile', async () => {
      const svc = makeService(baseProfile);
      const res = await svc.getSeekerProfilePublic('abc123def456', baseProfile.user_id);
      expect(res.slug).toBe('abc123def456');
    });

    it('allows anyone to view a public profile', async () => {
      const svc = makeService({ ...baseProfile, visibility: 'public' });
      const res = await svc.getSeekerProfilePublic('abc123def456');
      expect(res.slug).toBe('abc123def456');
    });
  });

  describe('Fix 2: unlock-contact & feature-job reject client cost and read price from DB', () => {
    it('unlockContactSchema rejects client-supplied cost=1', () => {
      const parsed = unlockContactSchema.safeParse({
        seekerId: '11111111-1111-4111-8111-111111111108',
        cost: 1,
      });
      expect(parsed.success).toBe(false);
    });

    it('unlockContactSchema rejects cost=0 and cost=-5', () => {
      expect(unlockContactSchema.safeParse({ seekerId: 's1', cost: 0 }).success).toBe(false);
      expect(unlockContactSchema.safeParse({ seekerId: 's1', cost: -5 }).success).toBe(false);
    });

    it('featureJobSchema rejects client-supplied cost=1', () => {
      const parsed = featureJobSchema.safeParse({
        jobId: '33333333-3333-4333-8333-333333333101',
        cost: 1,
      });
      expect(parsed.success).toBe(false);
    });

    it('WalletService.unlockCandidateContact reads cost from DB repository', async () => {
      const ledgerRepo = {
        getActionCost: vi.fn().mockResolvedValue(7),
        unlockContactAtomically: vi.fn().mockResolvedValue({
          success: true,
          cost: 7,
          remainingBalance: 3,
          seekerId: 's1',
        }),
      };
      const svc = new WalletService(ledgerRepo as never, { append: vi.fn() } as never);
      const res = await svc.unlockCandidateContact('emp1', 's1');
      expect(ledgerRepo.getActionCost).toHaveBeenCalledWith('unlock_candidate_contact');
      expect(ledgerRepo.unlockContactAtomically).toHaveBeenCalledWith({
        employerId: 'emp1',
        seekerId: 's1',
        cost: 7,
      });
      expect(res.cost).toBe(7);
    });

    it('WalletService.featureJob reads cost from DB and calls promote_job_with_ledger via featureJobAtomically', async () => {
      const ledgerRepo = {
        getActionCost: vi.fn().mockResolvedValue(12),
        featureJobAtomically: vi.fn().mockResolvedValue({
          success: true,
          cost: 12,
          remainingBalance: 8,
          featuredUntil: '2026-12-31T00:00:00.000Z',
        }),
      };
      const svc = new WalletService(ledgerRepo as never, { append: vi.fn() } as never);
      const res = await svc.featureJob('emp1', 'job1');
      expect(ledgerRepo.getActionCost).toHaveBeenCalledWith('feature_job_7d');
      expect(ledgerRepo.featureJobAtomically).toHaveBeenCalledWith({
        employerId: 'emp1',
        jobId: 'job1',
        durationDays: 7,
        cost: 12,
      });
      expect(res.cost).toBe(12);
    });

    it('WalletService.deductForFeaturedPromotion and negative recordTransaction use atomicDeduct', async () => {
      const ledgerRepo = {
        append: vi.fn(),
        atomicDeduct: vi.fn().mockResolvedValue({
          success: true,
          remainingBalance: 40,
          row: {
            id: 'l-1',
            user_id: 'emp1',
            amount: -10,
            reason: 'Featured job promotion: job1 (7 days)',
            actor_id: 'emp1',
            created_at: '2026-12-25T00:00:00.000Z',
          },
        }),
      };
      const svc = new WalletService(ledgerRepo as never, { append: vi.fn() } as never);
      const promo = await svc.deductForFeaturedPromotion('emp1', 'job1', 7, 10);
      expect(promo.remainingBalance).toBe(40);
      expect(ledgerRepo.atomicDeduct).toHaveBeenCalledTimes(1);
      expect(ledgerRepo.append).not.toHaveBeenCalled();

      await svc.recordTransaction({
        userId: 'emp1',
        amount: -10,
        reason: 'Manual debit',
        actorId: 'admin1',
      });
      expect(ledgerRepo.atomicDeduct).toHaveBeenCalledTimes(2);
      expect(ledgerRepo.append).not.toHaveBeenCalled();
    });
  });

  describe('Fix 3: CreditLedgerRepository.atomicDeduct delegates to atomic DB RPC', () => {
    it('calls rpc_deduct_credits instead of calculateBalance + append', async () => {
      const rpc = vi.fn().mockResolvedValue({
        data: { success: true, remaining_balance: 0, entry_id: 'e1' },
        error: null,
      });
      const repo = new CreditLedgerRepository({ rpc } as never);
      const res = await repo.atomicDeduct('u1', 10, 'Featured job posting: j1', 'u1');
      expect(rpc).toHaveBeenCalledWith('rpc_deduct_credits', {
        p_user_id: 'u1',
        p_amount: 10,
        p_reason: 'Featured job posting: j1',
        p_actor_id: 'u1',
      });
      expect(res.remainingBalance).toBe(0);
    });
  });

  describe('Follow-up: PUT /wallet/costs persists to DB + audit log & missing cost refuses debit', () => {
    it('setActionCost persists to credit_action_costs and appends ADMIN_COST_UPDATED audit log', async () => {
      const ledgerRepo = {
        setActionCost: vi.fn().mockResolvedValue(undefined),
      };
      const auditRepo = {
        append: vi.fn().mockResolvedValue(undefined),
      };
      const svc = new WalletService(ledgerRepo as never, auditRepo as never);
      await svc.setActionCost('feature_job', 15, 'admin-1');
      expect(ledgerRepo.setActionCost).toHaveBeenCalledWith('feature_job', 15);
      expect(auditRepo.append).toHaveBeenCalledWith(
        expect.objectContaining({
          actor_id: 'admin-1',
          action: 'ADMIN_COST_UPDATED',
          meta: expect.objectContaining({ action: 'feature_job', cost: 15 }),
        }),
      );
    });

    it('missing cost row in credit_action_costs refuses debit and never defaults', async () => {
      const repo = new CreditLedgerRepository({
        from: () => ({
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: null, error: null }),
            }),
          }),
        }),
      } as never);
      await expect(repo.getActionCost('feature_job')).rejects.toThrow(/ACTION_COST_NOT_CONFIGURED|not configured/i);
    });

    it('getAllActionCosts reads from DB repository', async () => {
      const ledgerRepo = {
        getAllActionCosts: vi.fn().mockResolvedValue({ job_application: 1, feature_job: 15 }),
      };
      const svc = new WalletService(ledgerRepo as never, { append: vi.fn() } as never);
      const costs = await svc.getAllActionCosts();
      expect(ledgerRepo.getAllActionCosts).toHaveBeenCalled();
      expect(costs).toEqual({ job_application: 1, feature_job: 15 });
    });
  });

  describe('POST /wallet/unlock-contact disabled', () => {
    it('returns 404 FEATURE_DISABLED with no debit', async () => {
      const { WalletController } = await import('../src/wallet/wallet.controller.js');
      const walletService = { unlockCandidateContact: vi.fn() };
      const controller = new WalletController(walletService as never, {} as never, {} as never);
      await expect(
        controller.unlockContact(
          { id: 'emp-1', role: 'employer' } as never,
          { seekerId: 's-1' } as never,
        ),
      ).rejects.toMatchObject({
        status: 404,
        response: expect.objectContaining({ code: 'FEATURE_DISABLED' }),
      });
      expect(walletService.unlockCandidateContact).not.toHaveBeenCalled();
    });
  });

  describe('Claim 4: JobsService.promoteJob reads duration-tiered price from credit_action_costs', () => {
    it('charges DB feature_job_14d cost (15) instead of flat feature_job or hardcoded value', async () => {
      const { JobsService } = await import('../src/jobs/jobs.service.js');
      const jobRow = {
        id: 'job-1',
        public_slug: 'slug-1',
        employer_id: 'emp-1',
        title: 'Test Job',
        description: 'Desc',
        category: 'white',
        employment_type: 'Full-time',
        experience_level: 'Fresher',
        min_pay: 10000,
        max_pay: 20000,
        city: 'Indore',
        district: 'Indore',
        state: 'Madhya Pradesh',
        openings: 1,
        skills: [],
        is_active: true,
        is_featured: true,
        featured_until: '2027-01-01T00:00:00.000Z',
        source: 'direct',
        created_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z',
      };
      const jobRepo = {
        promoteJobAtomically: vi.fn().mockResolvedValue({
          job: jobRow,
          cost: 15,
          remainingBalance: 35,
          featuredUntil: '2027-01-01T00:00:00.000Z',
        }),
      };
      const walletService = {
        getActionCost: vi.fn().mockResolvedValue(15),
      };
      const svc = new JobsService(
        jobRepo as never,
        {} as never,
        {} as never,
        walletService as never,
        {} as never,
        {} as never,
        {} as never,
      );

      const res = await svc.promoteJob('emp-1', 'job-1', { durationDays: 14 }, 'employer');
      expect(walletService.getActionCost).toHaveBeenCalledWith('feature_job_14d');
      expect(jobRepo.promoteJobAtomically).toHaveBeenCalledWith({
        userId: 'emp-1',
        jobId: 'job-1',
        durationDays: 14,
        cost: 15,
        userRole: 'employer',
      });
      expect(res.cost).toBe(15);
    });

    it('maps PROMOTION_EXCEEDS_EXPIRY, PRICE_MISMATCH, and ACTION_COST_NOT_CONFIGURED from promote_job_with_ledger', async () => {
      const makeRepo = (msg: string) =>
        new CreditLedgerRepository({
          rpc: vi.fn().mockResolvedValue({ data: null, error: { message: msg } }),
        } as never);

      await expect(
        makeRepo('PROMOTION_EXCEEDS_EXPIRY').featureJobAtomically({
          employerId: 'emp-1',
          jobId: 'job-1',
          durationDays: 30,
          cost: 160,
        }),
      ).rejects.toMatchObject({
        status: 409,
        response: expect.objectContaining({ code: 'PROMOTION_EXCEEDS_EXPIRY' }),
      });

      await expect(
        makeRepo('PRICE_MISMATCH').featureJobAtomically({
          employerId: 'emp-1',
          jobId: 'job-1',
          durationDays: 7,
          cost: 1,
        }),
      ).rejects.toMatchObject({
        status: 409,
        response: expect.objectContaining({ code: 'PRICE_MISMATCH' }),
      });

      await expect(
        makeRepo('ACTION_COST_NOT_CONFIGURED').featureJobAtomically({
          employerId: 'emp-1',
          jobId: 'job-1',
          durationDays: 7,
          cost: 50,
        }),
      ).rejects.toMatchObject({
        status: 400,
        response: expect.objectContaining({ code: 'ACTION_COST_NOT_CONFIGURED' }),
      });
    });
  });
});
