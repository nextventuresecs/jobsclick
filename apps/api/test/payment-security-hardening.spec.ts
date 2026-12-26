import { describe, it, expect, vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { RazorpayWebhookController } from '../src/wallet/razorpay.webhook.js';
import { WalletController } from '../src/wallet/wallet.controller.js';
import { PaymentRepository } from '../src/database/repositories/payment.repository.js';
import { createActorAuthorizationContext } from '../src/auth/authorization-context.js';
import type { PaymentService } from '../src/wallet/payment.service.js';
import type { AuditLogRepository } from '../src/database/repositories/audit-log.repository.js';
import type { PaymentRow } from '@indian-job-portal/database';

function makeReq(payload: Record<string, unknown>, headers: Record<string, unknown> = {}) {
  return {
    rawBody: Buffer.from(JSON.stringify(payload)),
    headers,
  } as unknown as FastifyRequest & { rawBody: Buffer };
}

describe('Payment security hardening', () => {
  it('passes effectiveEventId from req.headers to recordDispute on payment.dispute.created', async () => {
    const paymentService = {
      verifyWebhookSignature: vi.fn().mockReturnValue(true),
      recordDispute: vi.fn().mockResolvedValue({ status: 'recorded' }),
    } as unknown as PaymentService;
    const auditLogRepo = { append: vi.fn() } as unknown as AuditLogRepository;

    const controller = new RazorpayWebhookController(paymentService, auditLogRepo);
    await controller.handleRazorpayWebhook(
      'valid_sig',
      undefined,
      makeReq(
        {
          event: 'payment.dispute.created',
          payload: {
            dispute: { entity: { id: 'disp_1', payment_id: 'pay_1', amount: 59000, reason_code: 'fraud' } },
          },
        },
        { 'x-razorpay-event-id': 'evt_header_fallback' },
      ),
    );

    expect(paymentService.recordDispute).toHaveBeenCalledWith(
      'pay_1',
      'disp_1',
      59000,
      'fraud',
      'evt_header_fallback',
    );
  });

  it('rejects negative or non-integer refund amounts with 400', async () => {
    const paymentService = {
      verifyWebhookSignature: vi.fn().mockReturnValue(true),
      applyRefund: vi.fn(),
    } as unknown as PaymentService;
    const auditLogRepo = { append: vi.fn() } as unknown as AuditLogRepository;
    const controller = new RazorpayWebhookController(paymentService, auditLogRepo);

    for (const badAmount of [-500, 12.5, 0, 'NaN']) {
      await expect(
        controller.handleRazorpayWebhook(
          'valid_sig',
          'evt_ref_bad',
          makeReq({
            event: 'refund.processed',
            payload: {
              refund: { entity: { id: 'rfnd_1', payment_id: 'pay_1', amount: badAmount } },
            },
          }),
        ),
      ).rejects.toThrow(BadRequestException);
    }
    expect(paymentService.applyRefund).not.toHaveBeenCalled();
  });

  it('surfaces unknown_payment outcome on refund.processed instead of reporting refund_processed', async () => {
    const paymentService = {
      verifyWebhookSignature: vi.fn().mockReturnValue(true),
      applyRefund: vi.fn().mockResolvedValue({ status: 'unknown_payment' }),
    } as unknown as PaymentService;
    const auditLogRepo = { append: vi.fn().mockResolvedValue(undefined) } as unknown as AuditLogRepository;
    const controller = new RazorpayWebhookController(paymentService, auditLogRepo);

    const res = await controller.handleRazorpayWebhook(
      'valid_sig',
      'evt_ref_unknown',
      makeReq({
        event: 'refund.processed',
        payload: {
          refund: { entity: { id: 'rfnd_2', payment_id: 'pay_missing', amount: 1000 } },
        },
      }),
    );

    expect(res).toEqual(
      expect.objectContaining({
        status: 'ok',
        received: true,
        ignored: true,
        reason: 'unknown_payment',
      }),
    );
  });

  it('still returns 200 on unrecoverable anomaly when auditLogRepo.append fails', async () => {
    const paymentService = {
      verifyWebhookSignature: vi.fn().mockReturnValue(true),
      settleFromGateway: vi.fn().mockResolvedValue({ status: 'unknown_order' }),
    } as unknown as PaymentService;
    const auditLogRepo = {
      append: vi.fn().mockRejectedValue(new Error('audit db down')),
    } as unknown as AuditLogRepository;

    const controller = new RazorpayWebhookController(paymentService, auditLogRepo);
    const res = await controller.handleRazorpayWebhook(
      'valid_sig',
      'evt_anom_audit_fail',
      makeReq({
        event: 'payment.captured',
        payload: { payment: { entity: { id: 'pay_1', order_id: 'order_1', amount: 59000 } } },
      }),
    );

    expect(res).toEqual(
      expect.objectContaining({
        status: 'ok',
        received: true,
        ignored: true,
        reason: 'unknown_order',
      }),
    );
  });

  it('does not auto-seed FakeGateway inside RazorpayWebhookController', async () => {
    const seedPayment = vi.fn();
    const paymentService = {
      verifyWebhookSignature: vi.fn().mockReturnValue(true),
      settleFromGateway: vi.fn().mockResolvedValue({ status: 'settled' }),
      gateway: {
        fetchPayment: vi.fn().mockRejectedValue(new Error('not found')),
        seedPayment,
      },
    } as unknown as PaymentService;
    const auditLogRepo = { append: vi.fn() } as unknown as AuditLogRepository;

    const controller = new RazorpayWebhookController(paymentService, auditLogRepo);
    await controller.handleRazorpayWebhook(
      'valid_sig',
      'evt_no_seed',
      makeReq({
        event: 'payment.captured',
        payload: { payment: { entity: { id: 'pay_1', order_id: 'order_1', amount: 59000 } } },
      }),
    );

    expect(seedPayment).not.toHaveBeenCalled();
  });

  it('sets CSP and nosniff headers on HTML invoice and passes real actor role', async () => {
    const paymentService = {
      getInvoice: vi.fn().mockResolvedValue({}),
      getInvoiceHtml: vi.fn().mockResolvedValue('<!DOCTYPE html><html></html>'),
    } as unknown as PaymentService;
    const controller = new WalletController({} as never, paymentService, {} as PaymentRepository);
    const header = vi.fn().mockReturnThis();
    const reply = { header } as unknown as FastifyReply;

    await controller.getInvoice({ id: 'emp-1', role: 'employer' } as never, 'pay_1');
    expect(paymentService.getInvoice).toHaveBeenCalledWith('pay_1', 'emp-1', false, 'employer');

    await controller.getInvoiceHtml({ id: 'emp-1', role: 'employer' } as never, 'pay_1', reply);
    expect(paymentService.getInvoiceHtml).toHaveBeenCalledWith('pay_1', 'emp-1', false, 'employer');
    expect(header).toHaveBeenCalledWith('Content-Type', 'text/html; charset=utf-8');
    expect(header).toHaveBeenCalledWith('Cache-Control', 'no-store');
    expect(header).toHaveBeenCalledWith('X-Content-Type-Options', 'nosniff');
    expect(header).toHaveBeenCalledWith(
      'Content-Security-Policy',
      "default-src 'none'; style-src 'unsafe-inline'",
    );
  });

  it('returns null (not 403) for non-owner in findByIdOrOrderIdScoped to avoid existence leaks', async () => {
    const payment = {
      id: '10c7cc6a-de83-492e-ae03-ba3d75cd2f9b',
      user_id: '11111111-1111-4111-8111-111111111104',
    } as PaymentRow;
    const repo = Object.create(PaymentRepository.prototype) as PaymentRepository;
    repo.findById = vi.fn().mockResolvedValue(null);
    repo.findByGatewayOrderId = vi.fn().mockResolvedValue(null);
    repo.findByGatewayPaymentId = vi.fn().mockResolvedValue(payment);

    const otherCtx = createActorAuthorizationContext('11111111-1111-4111-8111-111111111199', 'employer', {
      tenant: { type: 'user', id: '11111111-1111-4111-8111-111111111199' },
    });
    await expect(repo.findByIdOrOrderIdScoped(otherCtx, 'pay_test_001')).resolves.toBeNull();
  });
});
