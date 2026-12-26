import { describe, it, expect, vi } from 'vitest';
import type { FastifyRequest } from 'fastify';
import { RazorpayWebhookController } from '../src/wallet/razorpay.webhook.js';
import type { PaymentService } from '../src/wallet/payment.service.js';
import type { AuditLogRepository } from '../src/database/repositories/audit-log.repository.js';

describe('RazorpayWebhookController unknown order & unrecoverable outcomes (P1 #4)', () => {
  it('returns 200 ignored and writes audit log when settleFromGateway reports unknown_order', async () => {
    const paymentService = {
      verifyWebhookSignature: vi.fn().mockReturnValue(true),
      settleFromGateway: vi.fn().mockResolvedValue({ status: 'unknown_order' }),
    } as unknown as PaymentService;
    const auditLogRepo = {
      append: vi.fn().mockResolvedValue(undefined),
    } as unknown as AuditLogRepository;

    const controller = new RazorpayWebhookController(paymentService, auditLogRepo);
    const rawBody = Buffer.from(
      JSON.stringify({
        event: 'payment.captured',
        payload: { payment: { entity: { id: 'pay_unknown', order_id: 'order_unknown', amount: 59000 } } },
      }),
    );

    const res = await controller.handleRazorpayWebhook('valid_sig', 'evt_unknown_1', {
      rawBody,
      headers: { 'x-razorpay-event-id': 'evt_unknown_1' },
    } as unknown as FastifyRequest & { rawBody: Buffer });

    expect(res).toEqual({
      status: 'ok',
      received: true,
      ignored: true,
      reason: 'unknown_order',
      orderId: 'order_unknown',
      paymentId: 'pay_unknown',
    });
    expect(paymentService.settleFromGateway).toHaveBeenCalledWith('order_unknown', 'pay_unknown', 'webhook', 'evt_unknown_1');
    expect(auditLogRepo.append).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'RAZORPAY_WEBHOOK_SETTLEMENT_ANOMALY',
      }),
    );
  });

  it('acknowledges amount_mismatch with 200 and audit log so Razorpay stops retrying', async () => {
    const paymentService = {
      verifyWebhookSignature: vi.fn().mockReturnValue(true),
      hasOrder: vi.fn().mockResolvedValue(true),
      settleFromGateway: vi.fn().mockResolvedValue({ status: 'amount_mismatch', paymentId: 'pay_1' }),
    } as unknown as PaymentService;
    const auditLogRepo = {
      append: vi.fn().mockResolvedValue(undefined),
    } as unknown as AuditLogRepository;

    const controller = new RazorpayWebhookController(paymentService, auditLogRepo);
    const rawBody = Buffer.from(
      JSON.stringify({
        event: 'payment.captured',
        payload: { payment: { entity: { id: 'pay_mm', order_id: 'order_mm', amount: 100 } } },
      }),
    );

    const res = await controller.handleRazorpayWebhook('valid_sig', 'evt_mm_1', {
      rawBody,
      headers: { 'x-razorpay-event-id': 'evt_mm_1' },
    } as unknown as FastifyRequest & { rawBody: Buffer });

    expect(res.status).toBe('ok');
    expect(res.received).toBe(true);
    expect(res.ignored).toBe(true);
    expect(res.reason).toBe('amount_mismatch');
    expect(auditLogRepo.append).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'RAZORPAY_WEBHOOK_SETTLEMENT_ANOMALY',
      }),
    );
  });
});
