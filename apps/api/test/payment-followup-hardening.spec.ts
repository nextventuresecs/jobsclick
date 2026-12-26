import { describe, it, expect, vi } from 'vitest';
import { BadRequestException, ConflictException } from '@nestjs/common';
import type { Database, PaymentRow, CreditLedgerRow } from '@indian-job-portal/database';
import { createSponsorshipOrderSchema } from '@indian-job-portal/validation';
import { PaymentService } from '../src/wallet/payment.service.js';
import { WalletService } from '../src/wallet/wallet.service.js';
import { WalletController } from '../src/wallet/wallet.controller.js';
import { PaymentRepository } from '../src/database/repositories/payment.repository.js';
import { CreditLedgerRepository } from '../src/database/repositories/credit-ledger.repository.js';
import type { AuditLogRepository } from '../src/database/repositories/audit-log.repository.js';
import type { RazorpayGateway } from '../src/wallet/razorpay.gateway.js';

function makePaymentRow(overrides: Partial<PaymentRow> = {}): PaymentRow {
  return {
    id: '10c7cc6a-de83-492e-ae03-ba3d75cd2f9b',
    user_id: '11111111-1111-4111-8111-111111111104',
    gateway_order_id: 'order_idem_1',
    gateway_payment_id: null,
    gateway_signature: null,
    pack_id: 'pack_starter',
    credits_added: 50,
    credits_to_grant: 50,
    amount_paise: 59000,
    amount_inr: 590,
    currency: 'INR',
    purpose: 'wallet',
    order_snapshot: {
      packId: 'pack_starter',
      packName: 'Starter Pack',
      credits: 50,
      baseAmountInr: 500,
      gstRate: 0.18,
      gstAmountInr: 90,
      totalAmountInr: 590,
      billingName: 'Acme Pvt Ltd',
      billingGstin: null,
    },
    billing_state_code: '27',
    terms_version: 'v1',
    status: 'created',
    metadata: {},
    invoice_number: null,
    payment_method: null,
    processed_at: null,
    processed_by: null,
    refunded_at: null,
    settled_at: null,
    tax_amount_inr: 90,
    idempotency_key: 'idem_order_1',
    created_at: '2026-12-26T00:00:00.000Z',
    updated_at: '2026-12-26T00:00:00.000Z',
    ...overrides,
  } as PaymentRow;
}

describe('Payment follow-up hardening', () => {
  it('removes processPaymentSuccess compatibility method from PaymentService', () => {
    expect('processPaymentSuccess' in PaymentService.prototype).toBe(false);
  });

  it('reuses existing order on duplicate createOrder idempotency key without calling gateway twice', async () => {
    const existing = makePaymentRow();
    const gateway = {
      keyId: 'rzp_test_key',
      createOrder: vi.fn(),
      fetchPayment: vi.fn(),
    } as unknown as RazorpayGateway;
    const repo = {
      findByUserIdempotencyKey: vi.fn().mockResolvedValue(existing),
      create: vi.fn(),
    } as unknown as PaymentRepository;

    const service = new PaymentService(gateway, repo);
    const res = await service.createOrder(
      existing.user_id,
      { packId: 'pack_starter', termsVersion: 'v1', idempotencyKey: 'idem_order_1' },
    );

    expect(res.orderId).toBe('order_idem_1');
    expect(res.amount).toBe(59000);
    expect(res.credits).toBe(50);
    expect(gateway.createOrder).not.toHaveBeenCalled();
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('reuses existing ledger row on duplicate wallet grant idempotency key', async () => {
    const existing: CreditLedgerRow = {
      id: 'led-1',
      user_id: 'u-1',
      amount: 25,
      reason: 'Promo bonus',
      actor_id: 'admin-1',
      idempotency_key: 'grant_key_1',
      created_at: '2026-12-26T00:00:00.000Z',
      expires_at: null,
      payment_id: null,
      ref_id: null,
      source: null,
    };
    const ledgerRepo = {
      findByUserIdempotencyKey: vi.fn().mockResolvedValue(existing),
      append: vi.fn(),
    } as unknown as CreditLedgerRepository;
    const auditRepo = {
      append: vi.fn().mockResolvedValue(undefined),
    } as unknown as AuditLogRepository;

    const wallet = new WalletService(ledgerRepo, auditRepo);
    const res = await wallet.recordTransaction({
      userId: 'u-1',
      amount: 25,
      reason: 'Promo bonus',
      actorId: 'admin-1',
      idempotencyKey: 'grant_key_1',
    });

    expect(res.id).toBe('led-1');
    expect(ledgerRepo.append).not.toHaveBeenCalled();
  });

  it('uses persisted gst_rate and hsn_code from invoice row', async () => {
    const payment = makePaymentRow({ status: 'captured' });
    const invRow: Database['public']['Tables']['invoices']['Row'] = {
      id: 'inv-1',
      payment_id: payment.id,
      kind: 'invoice',
      number: 'JC/2627/000010',
      fy: '2026-27',
      gst_rate: 0.12,
      hsn_code: '998314',
      taxable_paise: 10000,
      cgst_paise: 600,
      sgst_paise: 600,
      igst_paise: 0,
      total_paise: 11200,
      billing_snapshot: { name: 'Historical Co', gstin: null },
      pdf_path: null,
      emailed_at: null,
      issued_at: '2026-12-26T00:00:00.000Z',
    };
    const repo = {
      findByIdOrOrderIdScoped: vi.fn().mockResolvedValue(payment),
      findInvoicesByPaymentIds: vi.fn().mockResolvedValue([invRow]),
    } as unknown as PaymentRepository;

    const service = new PaymentService({ keyId: 'rzp_test_x' } as RazorpayGateway, repo);
    const inv = await service.getInvoice(payment.id, payment.user_id, false, 'employer');

    expect(inv.gstRate).toBe(0.12);
    expect(inv.hsnCode).toBe('998314');
  });

  it('computes fallback invoice tax in integer paise (inter-state IGST & exact sum)', async () => {
    const payment = makePaymentRow({
      status: 'captured',
      amount_paise: 59001,
      amount_inr: 590.01,
      billing_state_code: '23', // MP != supplier MH (27) → IGST
      order_snapshot: { packName: 'Starter Pack', billingName: 'MP Co' },
    });
    const repo = {
      findByIdOrOrderIdScoped: vi.fn().mockResolvedValue(payment),
      findInvoicesByPaymentIds: vi.fn().mockResolvedValue([]),
    } as unknown as PaymentRepository;

    const service = new PaymentService({ keyId: 'rzp_test_x' } as RazorpayGateway, repo);
    const inv = await service.getInvoice(payment.id, payment.user_id, false, 'employer');

    expect(inv.cgstInr).toBe(0);
    expect(inv.sgstInr).toBe(0);
    expect(inv.igstInr).toBeGreaterThan(0);
    const sumPaise = Math.round((inv.baseAmountInr + inv.igstInr) * 100);
    expect(sumPaise).toBe(59001);
  });

  it('paginates PaymentRepository.findByUserId with clamped limit (default 50, max 100)', async () => {
    const range = vi.fn().mockResolvedValue({ data: [], error: null });
    const order = vi.fn().mockReturnValue({ range });
    const eq = vi.fn().mockReturnValue({ order });
    const select = vi.fn().mockReturnValue({ eq });
    const supabase = { from: vi.fn().mockReturnValue({ select }) };

    const repo = new PaymentRepository(supabase as never);
    await repo.findByUserId('u-1');
    expect(range).toHaveBeenCalledWith(0, 49);

    await repo.findByUserId('u-1', { limit: 999, offset: 20 });
    expect(range).toHaveBeenCalledWith(20, 119);
  });

  it('pushes statuses filter into SQL before pagination range()', async () => {
    const range = vi.fn().mockResolvedValue({ data: [], error: null });
    const order = vi.fn().mockReturnValue({ range });
    const inFilter = vi.fn().mockReturnValue({ order });
    const eq = vi.fn().mockReturnValue({ in: inFilter, order });
    const select = vi.fn().mockReturnValue({ eq });
    const supabase = { from: vi.fn().mockReturnValue({ select }) };

    const repo = new PaymentRepository(supabase as never);
    await repo.findByUserId('u-1', {
      limit: 10,
      offset: 0,
      statuses: ['captured', 'partially_refunded', 'refunded'],
    });
    expect(inFilter).toHaveBeenCalledWith('status', ['captured', 'partially_refunded', 'refunded']);
    expect(range).toHaveBeenCalledWith(0, 9);
  });

  it('maps Postgres error.code 23505 (even without 23505 in message) to ConflictException and recovers on race', async () => {
    const single = vi.fn().mockResolvedValue({
      data: null,
      error: {
        code: '23505',
        message: 'duplicate key value violates unique constraint "payments_user_idempotency_uq"',
      },
    });
    const select = vi.fn().mockReturnValue({ single });
    const insert = vi.fn().mockReturnValue({ select });
    const supabase = { from: vi.fn().mockReturnValue({ insert }) };

    const repo = new PaymentRepository(supabase as never);
    await expect(
      repo.create({
        user_id: 'u-1',
        gateway_order_id: 'order_race',
        amount_paise: 59000,
        purpose: 'wallet',
        idempotency_key: 'race_key',
      }),
    ).rejects.toThrow(ConflictException);

    const existing = makePaymentRow({ idempotency_key: 'race_key' });
    const mockRepo = {
      findByUserIdempotencyKey: vi
        .fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(existing),
      create: vi.fn().mockRejectedValue(
        new ConflictException({ statusCode: 409, code: 'UNIQUE_VIOLATION', message: 'Duplicate' }),
      ),
    } as unknown as PaymentRepository;
    const gateway = {
      keyId: 'rzp_test_key',
      createOrder: vi.fn().mockResolvedValue({ id: 'order_race_new' }),
    } as unknown as RazorpayGateway;

    const service = new PaymentService(gateway, mockRepo);
    const res = await service.createOrder(existing.user_id, {
      packId: 'pack_starter',
      termsVersion: 'v1',
      idempotencyKey: 'race_key',
    });
    expect(res.orderId).toBe(existing.gateway_order_id);

    const ledgerInsert = vi.fn().mockResolvedValue({
      error: {
        code: '23505',
        message: 'duplicate key value violates unique constraint "credit_ledgers_user_idempotency_uq"',
      },
    });
    const ledgerRepo = new CreditLedgerRepository({ from: vi.fn().mockReturnValue({ insert: ledgerInsert }) } as never);
    await expect(
      ledgerRepo.append({
        id: 'led-race',
        user_id: 'u-1',
        amount: 10,
        reason: 'Bonus',
        actor_id: 'admin-1',
        idempotency_key: 'grant_race',
        created_at: '2026-12-26T00:00:00.000Z',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('throws 409 Conflict when reusing idempotency key with different payload', async () => {
    const existingOrder = makePaymentRow({ pack_id: 'pack_starter', idempotency_key: 'dup_key' });
    const payRepo = {
      findByUserIdempotencyKey: vi.fn().mockResolvedValue(existingOrder),
    } as unknown as PaymentRepository;
    const payService = new PaymentService({ keyId: 'rzp_test' } as RazorpayGateway, payRepo);
    await expect(
      payService.createOrder(existingOrder.user_id, {
        packId: 'pack_enterprise',
        termsVersion: 'v1',
        idempotencyKey: 'dup_key',
      }),
    ).rejects.toThrow(ConflictException);

    const existingLedger: CreditLedgerRow = {
      id: 'led-dup',
      user_id: 'u-1',
      amount: 25,
      reason: 'Promo bonus',
      actor_id: 'admin-1',
      idempotency_key: 'grant_dup',
      created_at: '2026-12-26T00:00:00.000Z',
      expires_at: null,
      payment_id: null,
      ref_id: null,
      source: null,
    };
    const ledgerRepo = {
      findByUserIdempotencyKey: vi.fn().mockResolvedValue(existingLedger),
      append: vi.fn(),
    } as unknown as CreditLedgerRepository;
    const walletService = new WalletService(ledgerRepo, { append: vi.fn() } as unknown as AuditLogRepository);
    await expect(
      walletService.recordTransaction({
        userId: 'u-1',
        amount: 100,
        reason: 'Promo bonus',
        actorId: 'admin-1',
        idempotencyKey: 'grant_dup',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects oversized Idempotency-Key header and omits idempotencyKey from createSponsorshipOrderSchema', async () => {
    const controller = new WalletController({} as never, {} as never, {} as never);
    await expect(
      controller.grantCredits(
        { id: 'admin-1', role: 'admin' } as never,
        { userId: 'u-1', amount: 10, reason: 'Bonus' },
        'x'.repeat(129),
      ),
    ).rejects.toThrow(BadRequestException);

    const parsed = createSponsorshipOrderSchema.safeParse({
      termsVersion: 'v1',
      billingStateCode: '23',
      idempotencyKey: 'should_be_rejected',
    });
    expect(parsed.success).toBe(false);
  });
});
