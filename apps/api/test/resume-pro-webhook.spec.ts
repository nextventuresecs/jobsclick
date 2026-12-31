import { describe, it, expect, vi, beforeEach } from 'vitest';
import crypto from 'node:crypto';
import type { FastifyRequest } from 'fastify';
import { RazorpayWebhookController } from '../src/wallet/razorpay.webhook.js';
import type { PaymentService } from '../src/wallet/payment.service.js';
import type { AuditLogRepository } from '../src/database/repositories/audit-log.repository.js';

const WEBHOOK_SECRET = 'test_webhook_secret_20_chars_minimum';

function sign(rawBody: string): string {
  return crypto.createHmac('sha256', WEBHOOK_SECRET).update(rawBody).digest('hex');
}

function makeRequest(rawBody: string, eventId: string): FastifyRequest & { rawBody: string } {
  return {
    rawBody,
    headers: {
      'x-razorpay-event-id': eventId,
    },
  } as unknown as FastifyRequest & { rawBody: string };
}

describe('Razorpay Webhook - Resume Pro Signed Fixtures', () => {
  let settleFromGateway: ReturnType<typeof vi.fn>;
  let applyRefund: ReturnType<typeof vi.fn>;
  let appendAudit: ReturnType<typeof vi.fn>;
  let controller: RazorpayWebhookController;

  beforeEach(() => {
    settleFromGateway = vi.fn().mockResolvedValue({
      status: 'settled',
      paymentId: 'pay-row-1',
      purpose: 'resume_pro',
    });
    applyRefund = vi.fn().mockResolvedValue({
      status: 'applied',
      payment_id: 'pay-row-1',
    });
    appendAudit = vi.fn().mockResolvedValue(undefined);

    const mockPaymentService = {
      verifyWebhookSignature: (raw: string | Buffer, sig: string) => {
        const expected = crypto
          .createHmac('sha256', WEBHOOK_SECRET)
          .update(raw)
          .digest('hex');
        return expected === sig;
      },
      settleFromGateway,
      applyRefund,
    } as unknown as PaymentService;

    const mockAudit = {
      append: appendAudit,
    } as unknown as AuditLogRepository;

    controller = new RazorpayWebhookController(mockPaymentService, mockAudit);
  });

  it('rejects invalid HMAC signature with 400 INVALID_SIGNATURE', async () => {
    const raw = JSON.stringify({ event: 'payment.captured', payload: {} });
    await expect(
      controller.handleRazorpayWebhook('bad-signature', 'evt_bad', makeRequest(raw, 'evt_bad')),
    ).rejects.toThrow(/Invalid Razorpay webhook signature/i);
    expect(settleFromGateway).not.toHaveBeenCalled();
  });

  it('settles verified payment.captured for resume_pro order', async () => {
    const raw = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_test_rpro_1',
            order_id: 'order_test_rpro_1',
            amount: 9900,
            currency: 'INR',
          },
        },
      },
    });
    const res = await controller.handleRazorpayWebhook(
      sign(raw),
      'evt_rpro_cap_1',
      makeRequest(raw, 'evt_rpro_cap_1'),
    );

    expect(res.status).toBe('ok');
    expect(res.received).toBe(true);
    expect(res.alreadyProcessed).toBe(false);
    expect(settleFromGateway).toHaveBeenCalledWith(
      'order_test_rpro_1',
      'pay_test_rpro_1',
      'webhook',
      'evt_rpro_cap_1',
    );
  });

  it('acknowledges duplicate webhook event idempotently', async () => {
    settleFromGateway.mockResolvedValueOnce({ status: 'duplicate_event' });
    const raw = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: { id: 'pay_test_rpro_1', order_id: 'order_test_rpro_1' },
        },
      },
    });
    const res = await controller.handleRazorpayWebhook(
      sign(raw),
      'evt_rpro_cap_1',
      makeRequest(raw, 'evt_rpro_cap_1'),
    );

    expect(res.status).toBe('ok');
    expect(res.alreadyProcessed).toBe(true);
  });

  it('records payment.failed attempt in audit log without settling', async () => {
    const raw = JSON.stringify({
      event: 'payment.failed',
      payload: {
        payment: {
          entity: {
            id: 'pay_test_fail_1',
            order_id: 'order_test_rpro_2',
            error_description: 'UPI declined',
          },
        },
      },
    });
    const res = await controller.handleRazorpayWebhook(
      sign(raw),
      'evt_rpro_fail_1',
      makeRequest(raw, 'evt_rpro_fail_1'),
    );

    expect(res.status).toBe('ok');
    expect(res.action).toBe('payment_failed_recorded');
    expect(settleFromGateway).not.toHaveBeenCalled();
    expect(appendAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'PAYMENT_FAILED_AT_GATEWAY',
      }),
    );
  });

  it('routes refund.processed to PaymentService.applyRefund with integer paise', async () => {
    const raw = JSON.stringify({
      event: 'refund.processed',
      payload: {
        refund: {
          entity: {
            id: 'rfnd_test_rpro_1',
            payment_id: 'pay_test_rpro_1',
            amount: 9900,
          },
        },
      },
    });
    const res = await controller.handleRazorpayWebhook(
      sign(raw),
      'evt_rpro_ref_1',
      makeRequest(raw, 'evt_rpro_ref_1'),
    );

    expect(res.status).toBe('ok');
    expect(applyRefund).toHaveBeenCalledWith(
      'pay_test_rpro_1',
      'rfnd_test_rpro_1',
      9900,
      'evt_rpro_ref_1',
    );
  });
});
