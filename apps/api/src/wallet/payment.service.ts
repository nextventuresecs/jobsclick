import {
  Injectable,
  Inject,
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import crypto from 'node:crypto';
import type { Database, PaymentRow } from '@indian-job-portal/database';
import {
  CREDIT_PACKS,
  computeInvoiceTax,
  type CreatePaymentOrderInput,
  type InvoiceResponse,
} from '@indian-job-portal/validation';
import { PaymentRepository, type SettlePaymentResult } from '../database/repositories/payment.repository.js';
import { createActorAuthorizationContext } from '../auth/authorization-context.js';
import { RAZORPAY_GATEWAY, type RazorpayGateway } from './razorpay.gateway.js';
import { verifyHmacHex, verifyCheckoutSignature } from './razorpay-signature.js';

export interface RazorpayOrderResult {
  orderId: string;
  amount: number; // in paise
  currency: string;
  keyId: string;
  packId: string;
  credits: number;
  baseAmountInr: number;
  gstAmountInr: number;
  totalAmountInr: number;
}

export type SettlementStatus =
  | 'settled'
  | 'already_settled'
  | 'duplicate_capture'
  | 'duplicate_event'
  | 'amount_mismatch'
  | 'unknown_order'
  | 'precondition_failed'
  | 'pending';

export interface SettlementOutcome {
  status: SettlementStatus;
  paymentId?: string;
  purpose?: string;
}

@Injectable()
export class PaymentService {
  private readonly logger = new Logger(PaymentService.name);
  private readonly keySecret: string;
  private readonly webhookSecret: string;

  constructor(
    @Inject(RAZORPAY_GATEWAY)
    private readonly gateway: RazorpayGateway,
    @Inject(PaymentRepository)
    private readonly paymentRepository: PaymentRepository,
  ) {
    this.keySecret = process.env['RAZORPAY_KEY_SECRET'] || '';
    this.webhookSecret = process.env['RAZORPAY_WEBHOOK_SECRET'] || '';
  }

  get keyId(): string {
    return this.gateway.keyId;
  }

  private formatOrderResult(payment: PaymentRow): RazorpayOrderResult {
    const snap = (payment.order_snapshot || payment.metadata || {}) as Record<string, unknown>;
    const pack = payment.pack_id ? CREDIT_PACKS[payment.pack_id] : null;
    const baseAmountInr = Number(snap['baseAmountInr'] ?? pack?.priceInr ?? 0);
    const gstAmountInr = Number(snap['gstAmountInr'] ?? pack?.gstAmountInr ?? 0);
    const totalAmountInr = Number(snap['totalAmountInr'] ?? payment.amount_inr);
    const totalPaise = payment.amount_paise ?? Math.round(payment.amount_inr * 100);
    return {
      orderId: payment.gateway_order_id,
      amount: totalPaise,
      currency: payment.currency || 'INR',
      keyId: this.gateway.keyId,
      packId: payment.pack_id ?? String(snap['packId'] ?? ''),
      credits: payment.credits_to_grant || payment.credits_added || pack?.credits || 0,
      baseAmountInr,
      gstAmountInr,
      totalAmountInr,
    };
  }

  /**
   * Create Razorpay payment order for wallet recharge (WAL-03)
   * Price from CREDIT_PACKS only. Server snapshot sets exact paise and credits.
   * Honors optional idempotency key to prevent duplicate Razorpay orders on retry.
   */
  async createOrder(
    userId: string,
    input: CreatePaymentOrderInput,
    idempotencyKey?: string,
  ): Promise<RazorpayOrderResult> {
    const pack = CREDIT_PACKS[input.packId];
    if (!pack) {
      throw new BadRequestException({
        statusCode: 400,
        code: 'INVALID_PACK',
        message: `Credit pack '${input.packId}' is not valid`,
      });
    }

    const effectiveKey = (idempotencyKey ?? input.idempotencyKey ?? '').trim() || null;
    if (effectiveKey) {
      const existing = await this.paymentRepository.findByUserIdempotencyKey(userId, effectiveKey);
      if (existing) {
        if (existing.pack_id !== input.packId) {
          throw new ConflictException({
            statusCode: 409,
            code: 'IDEMPOTENCY_KEY_CONFLICT',
            message: 'Idempotency key was already used for a different credit pack',
          });
        }
        return this.formatOrderResult(existing);
      }
    }

    const amountInPaise = Math.round(pack.totalAmountInr * 100);
    const receipt = `rcpt_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;

    let gatewayOrder: { id: string };
    try {
      gatewayOrder = await this.gateway.createOrder({
        amountPaise: amountInPaise,
        receipt,
        notes: {
          userId,
          packId: pack.id,
          credits: pack.credits.toString(),
          customerGstin: input.billingGstin || '',
        },
      });
    } catch (err) {
      this.logger.error(`Gateway order creation failed: ${(err as Error).message}`);
      throw new BadRequestException({
        statusCode: 400,
        code: 'ORDER_CREATION_FAILED',
        message: 'Failed to create payment order with payment gateway',
      });
    }

    const paymentRecordId = crypto.randomUUID();
    const now = new Date().toISOString();

    const snapshot = {
      packId: pack.id,
      packName: pack.name,
      credits: pack.credits,
      baseAmountInr: pack.priceInr,
      gstRate: pack.gstRate,
      gstAmountInr: pack.gstAmountInr,
      totalAmountInr: pack.totalAmountInr,
      billingName: input.billingName ?? '',
      billingEmail: input.billingEmail ?? '',
      billingPhone: input.billingPhone ?? '',
      billingAddress: input.billingAddress ?? '',
      billingGstin: input.billingGstin ?? null,
    };

    try {
      await this.paymentRepository.create({
        id: paymentRecordId,
        user_id: userId,
        gateway_order_id: gatewayOrder.id,
        gateway_payment_id: null,
        gateway_signature: null,
        pack_id: pack.id,
        credits_added: pack.credits,
        credits_to_grant: pack.credits,
        amount_paise: amountInPaise,
        amount_inr: pack.totalAmountInr,
        currency: 'INR',
        purpose: 'wallet',
        billing_state_code: input.billingStateCode ?? null,
        terms_version: input.termsVersion,
        idempotency_key: effectiveKey,
        status: 'created',
        order_snapshot: snapshot,
        metadata: snapshot,
        created_at: now,
        updated_at: now,
      });
    } catch (err) {
      if (effectiveKey && err instanceof ConflictException) {
        const existing = await this.paymentRepository.findByUserIdempotencyKey(userId, effectiveKey);
        if (existing) {
          if (existing.pack_id !== input.packId) {
            throw new ConflictException({
              statusCode: 409,
              code: 'IDEMPOTENCY_KEY_CONFLICT',
              message: 'Idempotency key was already used for a different credit pack',
            });
          }
          return this.formatOrderResult(existing);
        }
      }
      throw err;
    }

    return {
      orderId: gatewayOrder.id,
      amount: amountInPaise,
      currency: 'INR',
      keyId: this.gateway.keyId,
      packId: pack.id,
      credits: pack.credits,
      baseAmountInr: pack.priceInr,
      gstAmountInr: pack.gstAmountInr,
      totalAmountInr: pack.totalAmountInr,
    };
  }

  /**
   * Settle payment with facts fetched authoritatively from Razorpay gateway.
   * Dispatches to database RPC public.rpc_settle_payment.
   */
  async settleFromGateway(
    orderId: string,
    paymentId: string,
    source: string,
    eventId?: string,
  ): Promise<SettlementOutcome> {
    let p: Awaited<ReturnType<RazorpayGateway['fetchPayment']>>;
    try {
      p = await this.gateway.fetchPayment(paymentId);
    } catch (err) {
      const detail =
        err instanceof Error
          ? err.message
          : typeof err === 'object' && err !== null && 'error' in err
            ? String((err as { error?: { description?: unknown } }).error?.description ?? 'Gateway fetch failed')
            : 'Gateway fetch failed';
      this.logger.error(`Gateway fetchPayment failed for ${paymentId}: ${detail}`);
      throw new InternalServerErrorException('Payment gateway verification failed');
    }

    if (p.orderId !== orderId) {
      throw new BadRequestException({
        statusCode: 400,
        code: 'ORDER_MISMATCH',
        message: 'Gateway payment order_id does not match the requested order_id',
      });
    }

    if (p.status === 'authorized') {
      this.logger.warn(`Payment ${paymentId} is in authorized state; capture may be pending`);
      return { status: 'pending' };
    }

    if (p.status !== 'captured') {
      return { status: 'pending' };
    }

    const res: SettlePaymentResult = await this.paymentRepository.settlePayment({
      gatewayOrderId: orderId,
      gatewayPaymentId: paymentId,
      amountPaise: p.amountPaise,
      currency: p.currency,
      method: p.method,
      eventId: eventId ?? null,
      source,
    });

    switch (res.status) {
      case 'settled':
        return { status: 'settled', paymentId: res.payment_id, purpose: res.purpose };
      case 'already_settled':
        return { status: 'already_settled', paymentId: res.payment_id, purpose: res.purpose };
      case 'duplicate_capture':
        return { status: 'duplicate_capture', paymentId: res.payment_id };
      case 'duplicate_event':
        return { status: 'duplicate_event' };
      case 'amount_mismatch':
        return { status: 'amount_mismatch', paymentId: res.payment_id };
      case 'unknown_order':
        return { status: 'unknown_order' };
      case 'precondition_failed':
        return { status: 'precondition_failed', paymentId: res.payment_id };
      default:
        throw new InternalServerErrorException(
          `Unhandled settlement status: ${(res as { status: string }).status}`,
        );
    }
  }

  /**
   * Webhook Signature Verification (HMAC SHA256)
   */
  verifyWebhookSignature(rawBody: string | Buffer, signature: string): boolean {
    return verifyHmacHex(rawBody, signature, this.webhookSecret);
  }

  /**
   * Direct client checkout signature verification (HMAC SHA256 of orderId|paymentId)
   */
  verifyClientPaymentSignature(orderId: string, paymentId: string, signature: string): boolean {
    return verifyCheckoutSignature(orderId, paymentId, signature, this.keySecret);
  }

  /**
   * Format invoice for response
   */
  private formatInvoice(
    payment: PaymentRow,
    invoiceRecord?: Database['public']['Tables']['invoices']['Row'],
  ): InvoiceResponse {
    const meta = (payment.order_snapshot || payment.metadata || {}) as Record<string, unknown>;
    const pack = payment.pack_id ? CREDIT_PACKS[payment.pack_id] : null;

    if (invoiceRecord) {
      const snap = (invoiceRecord.billing_snapshot || {}) as Record<string, unknown>;
      return {
        invoiceNumber: invoiceRecord.number,
        paymentId: payment.id,
        orderId: payment.gateway_order_id,
        date: invoiceRecord.issued_at || payment.created_at,
        hsnCode: invoiceRecord.hsn_code || '998311',
        packId: payment.pack_id ?? undefined,
        packName: (meta['packName'] as string) || pack?.name || 'Credit Pack',
        credits: payment.credits_added ?? 0,
        baseAmountInr: Number(invoiceRecord.taxable_paise) / 100,
        gstRate: Number(invoiceRecord.gst_rate ?? 0.18),
        cgstInr: Number(invoiceRecord.cgst_paise) / 100,
        sgstInr: Number(invoiceRecord.sgst_paise) / 100,
        igstInr: Number(invoiceRecord.igst_paise) / 100,
        totalAmountInr: Number(invoiceRecord.total_paise) / 100,
        customerName: (snap['name'] as string) || (meta['billingName'] as string) || 'Customer',
        customerGstin: (snap['gstin'] as string) || (meta['billingGstin'] as string) || null,
        status: payment.status,
      };
    }

    // Fallback when invoice row is not yet issued: pure integer-paise arithmetic.
    const totalPaise =
      typeof payment.amount_paise === 'number' &&
      Number.isSafeInteger(payment.amount_paise) &&
      payment.amount_paise > 0
        ? payment.amount_paise
        : Math.round(payment.amount_inr * 100);
    const buyerStateCode = (payment.billing_state_code || '27').trim();
    const tax = computeInvoiceTax(totalPaise, buyerStateCode, '27');

    return {
      invoiceNumber: payment.invoice_number || `INV-${payment.id.slice(0, 8).toUpperCase()}`,
      paymentId: payment.id,
      orderId: payment.gateway_order_id,
      date: payment.created_at,
      hsnCode: (meta['hsnCode'] as string) || '998311',
      packId: payment.pack_id ?? undefined,
      packName: (meta['packName'] as string) || pack?.name || 'Credit Pack',
      credits: payment.credits_added ?? 0,
      baseAmountInr: tax.taxablePaise / 100,
      gstRate: Number(meta['gstRate'] ?? 0.18),
      cgstInr: tax.cgstPaise / 100,
      sgstInr: tax.sgstPaise / 100,
      igstInr: tax.igstPaise / 100,
      totalAmountInr: tax.totalPaise / 100,
      customerName: (meta['billingName'] as string) || 'Customer',
      customerGstin: (meta['billingGstin'] as string) || null,
      status: payment.status,
    };
  }

  async getUserInvoices(
    userId: string,
    pagination?: { readonly limit?: number; readonly offset?: number },
  ): Promise<InvoiceResponse[]> {
    const settledPayments = await this.paymentRepository.findByUserId(userId, {
      ...pagination,
      statuses: ['captured', 'partially_refunded', 'refunded'],
    });
    if (settledPayments.length === 0) {
      return [];
    }

    const paymentIds = settledPayments.map((p) => p.id);
    const invoiceRows = await this.paymentRepository.findInvoicesByPaymentIds(paymentIds);
    const invoiceMap = new Map<string, Database['public']['Tables']['invoices']['Row']>();
    for (const inv of invoiceRows) {
      if (inv.kind === 'invoice' && !invoiceMap.has(inv.payment_id)) {
        invoiceMap.set(inv.payment_id, inv);
      }
    }

    return settledPayments.map((p) => this.formatInvoice(p, invoiceMap.get(p.id)));
  }

  async getInvoice(
    paymentIdOrOrderId: string,
    userId: string,
    isAdmin = false,
    actorRole?: string,
  ): Promise<InvoiceResponse> {
    const resolvedRole = actorRole || (isAdmin ? 'admin' : 'job_seeker');
    const ctx = createActorAuthorizationContext(userId, resolvedRole, {
      tenant: { type: isAdmin ? 'platform' : 'user', id: userId },
    });
    const payment = await this.paymentRepository.findByIdOrOrderIdScoped(ctx, paymentIdOrOrderId);
    if (!payment) {
      throw new NotFoundException('Payment record not found');
    }
    if (!['captured', 'partially_refunded', 'refunded'].includes(payment.status)) {
      throw new BadRequestException({
        statusCode: 400,
        code: 'PAYMENT_NOT_CAPTURED',
        message: 'Invoice cannot be generated for uncaptured payment',
      });
    }
    const invoices = await this.paymentRepository.findInvoicesByPaymentIds([payment.id]);
    const invoiceRecord = invoices.find((inv) => inv.kind === 'invoice') || invoices[0];
    return this.formatInvoice(payment, invoiceRecord);
  }

  async applyRefund(
    gatewayPaymentId: string,
    gatewayRefundId: string,
    refundPaise: number,
    eventId?: string | null,
  ) {
    return this.paymentRepository.applyRefund({
      gatewayPaymentId,
      gatewayRefundId,
      refundPaise,
      eventId,
    });
  }

  async recordDispute(
    gatewayPaymentId: string,
    disputeId: string,
    amountPaise: number,
    reason?: string | null,
    eventId?: string | null,
  ) {
    return this.paymentRepository.recordDispute({
      gatewayPaymentId,
      disputeId,
      amountPaise,
      reason,
      eventId,
    });
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  async getInvoiceHtml(
    paymentId: string,
    userId: string,
    isAdmin = false,
    actorRole?: string,
  ): Promise<string> {
    const inv = await this.getInvoice(paymentId, userId, isAdmin, actorRole);
    const invoiceNumber = this.escapeHtml(inv.invoiceNumber);
    const customerName = this.escapeHtml(inv.customerName || '');
    const customerGstin = this.escapeHtml(inv.customerGstin || '');
    const hsnCode = this.escapeHtml(inv.hsnCode || '998311');
    const taxLines =
      inv.igstInr > 0
        ? `  <p>IGST: ₹${inv.igstInr.toFixed(2)}</p>`
        : `  <p>CGST: ₹${inv.cgstInr.toFixed(2)}</p>\n  <p>SGST: ₹${inv.sgstInr.toFixed(2)}</p>`;
    return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>TAX INVOICE ${invoiceNumber}</title></head>
<body>
  <h1>TAX INVOICE</h1>
  <p>Invoice No: ${invoiceNumber}</p>
  <p>Customer Name: ${customerName}</p>
  <p>GSTIN: ${customerGstin}</p>
  <p>SAC Code: ${hsnCode}</p>
  <p>Base Amount: ₹${inv.baseAmountInr.toFixed(2)}</p>
${taxLines}
  <p>Total: ₹${inv.totalAmountInr.toFixed(2)}</p>
</body>
</html>`;
  }
}
