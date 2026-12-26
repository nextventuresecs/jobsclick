import { describe, it, expect, vi } from 'vitest';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { PaymentService } from '../src/wallet/payment.service.js';
import { WalletController } from '../src/wallet/wallet.controller.js';
import { PaymentRepository } from '../src/database/repositories/payment.repository.js';
import { createActorAuthorizationContext } from '../src/auth/authorization-context.js';
import type { PaymentRow } from '@indian-job-portal/database';
import type { RazorpayGateway } from '../src/wallet/razorpay.gateway.js';

function makeCapturedPayment(overrides: Partial<PaymentRow> = {}): PaymentRow {
  return {
    id: '10c7cc6a-de83-492e-ae03-ba3d75cd2f9b',
    user_id: '11111111-1111-4111-8111-111111111104',
    gateway_order_id: 'order_test_001',
    gateway_payment_id: 'pay_test_001',
    amount_inr: 590,
    amount_paise: 59000,
    credits_added: 50,
    credits_to_grant: 50,
    pack_id: 'pack_starter',
    status: 'captured',
    currency: 'INR',
    created_at: '2026-12-26T00:00:00.000Z',
    updated_at: '2026-12-26T00:00:00.000Z',
    invoice_number: 'INV-2026-0001',
    order_snapshot: {
      packName: 'Starter Pack',
      baseAmountInr: 500,
      gstAmountInr: 90,
      billingName: '<script>alert(1)</script>',
      billingGstin: '23"<img src=x onerror=alert(2)>',
    },
    metadata: {},
    ...overrides,
  } as PaymentRow;
}

describe('Invoice HTML hardening (P1 #3)', () => {
  it('HTML-escapes customerName, customerGstin, and invoiceNumber to prevent stored XSS', async () => {
    const payment = makeCapturedPayment();
    const repo = {
      findByIdOrOrderIdScoped: vi.fn().mockResolvedValue(payment),
      findInvoicesByPaymentIds: vi.fn().mockResolvedValue([
        {
          id: 'inv-1',
          payment_id: payment.id,
          kind: 'invoice',
          number: 'INV-<xss>',
          fy: '2026-27',
          taxable_paise: 50000,
          cgst_paise: 4500,
          sgst_paise: 4500,
          igst_paise: 0,
          total_paise: 59000,
          billing_snapshot: {
            name: '<script>alert("xss")</script>',
            gstin: '23"<svg onload=alert(1)>',
          },
          pdf_path: null,
          emailed_at: null,
          issued_at: '2026-12-26T00:00:00.000Z',
        },
      ]),
    } as unknown as PaymentRepository;

    const service = new PaymentService({ keyId: 'rzp_test_x' } as RazorpayGateway, repo);
    const html = await service.getInvoiceHtml(payment.id, payment.user_id, false);

    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<svg');
    expect(html).not.toContain('<xss>');
    expect(html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
    expect(html).toContain('&lt;svg onload=alert(1)&gt;');
    expect(html).toContain('CGST: ₹45.00');
    expect(html).toContain('SGST: ₹45.00');
  });

  it('renders IGST line for inter-state invoices when igstInr > 0', async () => {
    const payment = makeCapturedPayment();
    const repo = {
      findByIdOrOrderIdScoped: vi.fn().mockResolvedValue(payment),
      findInvoicesByPaymentIds: vi.fn().mockResolvedValue([
        {
          id: 'inv-2',
          payment_id: payment.id,
          kind: 'invoice',
          number: 'INV-2026-0002',
          fy: '2026-27',
          taxable_paise: 50000,
          cgst_paise: 0,
          sgst_paise: 0,
          igst_paise: 9000,
          total_paise: 59000,
          billing_snapshot: { name: 'Interstate Co', gstin: '27AAAAA0000A1Z5' },
          pdf_path: null,
          emailed_at: null,
          issued_at: '2026-12-26T00:00:00.000Z',
        },
      ]),
    } as unknown as PaymentRepository;

    const service = new PaymentService({ keyId: 'rzp_test_x' } as RazorpayGateway, repo);
    const html = await service.getInvoiceHtml(payment.id, payment.user_id, false);

    expect(html).toContain('IGST: ₹90.00');
    expect(html).not.toContain('CGST:');
    expect(html).not.toContain('SGST:');
  });

  it('WalletController.getInvoiceHtml only sets text/html header after service succeeds', async () => {
    const paymentService = {
      getInvoiceHtml: vi.fn().mockRejectedValue(new NotFoundException('Payment record not found')),
    } as unknown as PaymentService;
    const controller = new WalletController({} as never, paymentService, {} as PaymentRepository);
    const header = vi.fn().mockReturnThis();
    const reply = { header } as unknown as FastifyReply;

    await expect(
      controller.getInvoiceHtml({ id: 'u1', role: 'employer' } as never, 'missing-id', reply),
    ).rejects.toThrow(NotFoundException);
    expect(header).not.toHaveBeenCalledWith('Content-Type', expect.stringContaining('text/html'));

    (paymentService.getInvoiceHtml as ReturnType<typeof vi.fn>).mockResolvedValue('<!DOCTYPE html><html></html>');
    const result = await controller.getInvoiceHtml({ id: 'u1', role: 'employer' } as never, 'pay_123', reply);
    expect(header).toHaveBeenCalledWith('Content-Type', 'text/html; charset=utf-8');
    expect(header).toHaveBeenCalledWith('Cache-Control', 'no-store');
    expect(result).toBe('<!DOCTYPE html><html></html>');
  });

  it('PaymentRepository.findByIdOrOrderIdScoped falls back to gateway_payment_id and enforces ownership', async () => {
    const payment = makeCapturedPayment();
    const repo = Object.create(PaymentRepository.prototype) as PaymentRepository;
    repo.findById = vi.fn().mockResolvedValue(null);
    repo.findByGatewayOrderId = vi.fn().mockResolvedValue(null);
    repo.findByGatewayPaymentId = vi.fn().mockResolvedValue(payment);

    const ownerCtx = createActorAuthorizationContext(payment.user_id, 'employer', {
      tenant: { type: 'user', id: payment.user_id },
    });
    const found = await repo.findByIdOrOrderIdScoped(ownerCtx, 'pay_test_001');
    expect(found?.id).toBe(payment.id);
    expect(repo.findByGatewayPaymentId).toHaveBeenCalledWith('pay_test_001');

    const otherCtx = createActorAuthorizationContext('11111111-1111-4111-8111-111111111199', 'employer', {
      tenant: { type: 'user', id: '11111111-1111-4111-8111-111111111199' },
    });
    await expect(repo.findByIdOrOrderIdScoped(otherCtx, 'pay_test_001')).rejects.toThrow(ForbiddenException);
  });
});
