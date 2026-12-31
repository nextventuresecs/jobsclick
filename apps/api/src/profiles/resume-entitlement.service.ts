import {
  ConflictException,
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, PaymentRow } from '@indian-job-portal/database';
import type { ResumeEntitlement, ResumeEntitlementStatus } from '@indian-job-portal/validation';
import { SUPABASE_CLIENT } from '../database/supabase.provider.js';
import { PaymentRepository } from '../database/repositories/payment.repository.js';
import { RAZORPAY_GATEWAY, type RazorpayGateway } from '../wallet/razorpay.gateway.js';

export interface ResumeProCheckoutResult {
  orderId: string;
  amountPaise: number;
  currency: 'INR';
  keyId: string;
  reused: boolean;
}

export function getResumeProPricePaise(): number {
  const raw = Number(process.env['RESUME_PRO_PRICE_PAISE'] ?? '9900');
  if (Number.isSafeInteger(raw) && raw > 0) return raw;
  return 9900;
}

@Injectable()
export class ResumeEntitlementService {
  private readonly logger = new Logger(ResumeEntitlementService.name);

  constructor(
    @Optional() @Inject(SUPABASE_CLIENT) private readonly supabase?: SupabaseClient<Database>,
    @Optional() @Inject(PaymentRepository) private readonly paymentRepository?: PaymentRepository,
    @Optional() @Inject(RAZORPAY_GATEWAY) private readonly gateway?: RazorpayGateway,
  ) {}

  async getStatus(userId: string): Promise<ResumeEntitlement> {
    const pricePaise = getResumeProPricePaise();
    if (!this.supabase) {
      return { tier: 'free', status: 'none', pricePaise, currency: 'INR' };
    }

    // 1. Check authoritative resume_entitlements row
    const { data: entitlement, error: entErr } = await this.supabase
      .from('resume_entitlements')
      .select('tier, status, payment_id')
      .eq('user_id', userId)
      .maybeSingle();

    if (entErr && entErr.code !== '42P01' && entErr.code !== 'PGRST205') {
      this.logger.warn(`resume_entitlements lookup failed: ${entErr.message}`);
    }

    if (entitlement && entitlement.status === 'active') {
      return {
        tier: 'pro',
        status: 'active',
        pricePaise,
        currency: 'INR',
      };
    }

    // 2. Check latest resume_pro payment state to surface pending / failed / refunded accurately
    const { data: latestPay, error: payErr } = await this.supabase
      .from('payments')
      .select('gateway_order_id, status')
      .eq('user_id', userId)
      .eq('purpose', 'resume_pro')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (payErr) {
      this.logger.warn(`resume_pro payment lookup failed: ${payErr.message}`);
      return { tier: 'free', status: 'none', pricePaise, currency: 'INR' };
    }

    if (!latestPay) {
      return {
        tier: 'free',
        status: entitlement?.status === 'revoked' ? 'refunded' : 'none',
        pricePaise,
        currency: 'INR',
      };
    }

    let status: ResumeEntitlementStatus = 'none';
    if (latestPay.status === 'created' || latestPay.status === 'authorized') {
      status = 'pending';
    } else if (latestPay.status === 'failed' || latestPay.status === 'expired') {
      status = 'failed';
    } else if (latestPay.status === 'refunded' || entitlement?.status === 'revoked') {
      status = 'refunded';
    } else if (latestPay.status === 'captured') {
      // Captured but entitlement not active yet — webhook settlement in progress
      status = 'pending';
    }

    return {
      tier: 'free',
      status,
      pricePaise,
      currency: 'INR',
      orderId: status === 'pending' ? latestPay.gateway_order_id : undefined,
    };
  }

  /**
   * Creates or returns the single open Razorpay test-mode order for Resume Pro.
   * Price comes strictly from RESUME_PRO_PRICE_PAISE (server config only).
   * Never unlocks Pro — only verified, idempotent webhook settlement unlocks Pro.
   */
  async createCheckout(
    userId: string,
    idempotencyKey?: string,
  ): Promise<ResumeProCheckoutResult> {
    if (!this.supabase || !this.paymentRepository || !this.gateway) {
      throw new ServiceUnavailableException({
        code: 'PAYMENT_SERVICE_UNAVAILABLE',
        message: 'Resume Pro checkout service is not configured',
      });
    }

    const pricePaise = getResumeProPricePaise();

    // 1. Block if already active Pro
    const current = await this.getStatus(userId);
    if (current.tier === 'pro' && current.status === 'active') {
      throw new ConflictException({
        code: 'ALREADY_PRO',
        message: 'Resume Pro is already active for this account',
      });
    }

    // 2. Enforce one open resume_pro order per user (return existing instead of creating duplicate)
    const { data: openOrder, error: openErr } = await this.supabase
      .from('payments')
      .select('gateway_order_id, amount_paise, currency')
      .eq('user_id', userId)
      .eq('purpose', 'resume_pro')
      .in('status', ['created', 'authorized'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (openErr) {
      throw new InternalServerErrorException({ code: 'PAYMENT_LOOKUP_FAILED' });
    }

    if (openOrder) {
      return {
        orderId: openOrder.gateway_order_id,
        amountPaise: Number(openOrder.amount_paise ?? pricePaise),
        currency: 'INR',
        keyId: this.gateway.keyId,
        reused: true,
      };
    }

    // 3. Honor optional Idempotency-Key header
    const effectiveKey = idempotencyKey?.trim() || null;
    if (effectiveKey) {
      const existing = await this.paymentRepository.findByUserIdempotencyKey(userId, effectiveKey);
      if (existing && existing.purpose === 'resume_pro') {
        return {
          orderId: existing.gateway_order_id,
          amountPaise: Number(existing.amount_paise ?? pricePaise),
          currency: 'INR',
          keyId: this.gateway.keyId,
          reused: true,
        };
      }
    }

    // 4. Create new Razorpay order strictly using server price
    const receipt = `rpro_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
    const gatewayOrder = await this.gateway.createOrder({
      amountPaise: pricePaise,
      receipt,
      notes: {
        userId,
        purpose: 'resume_pro',
      },
    });

    const now = new Date().toISOString();
    const snapshot = {
      purpose: 'resume_pro',
      pricePaise,
      currency: 'INR',
    };

    try {
      await this.paymentRepository.create({
        id: crypto.randomUUID(),
        user_id: userId,
        gateway_order_id: gatewayOrder.id,
        gateway_payment_id: null,
        gateway_signature: null,
        pack_id: null,
        credits_added: 0,
        credits_to_grant: 0,
        amount_paise: pricePaise,
        amount_inr: Number((pricePaise / 100).toFixed(2)),
        currency: 'INR',
        purpose: 'resume_pro',
        idempotency_key: effectiveKey,
        status: 'created' as PaymentRow['status'],
        order_snapshot: snapshot,
        metadata: snapshot,
        created_at: now,
        updated_at: now,
      });
    } catch (err) {
      // Handle race with unique partial index idx_payments_one_open_resume_pro
      if (err instanceof ConflictException) {
        const { data: raced } = await this.supabase
          .from('payments')
          .select('gateway_order_id, amount_paise')
          .eq('user_id', userId)
          .eq('purpose', 'resume_pro')
          .in('status', ['created', 'authorized'])
          .limit(1)
          .maybeSingle();
        if (raced) {
          return {
            orderId: raced.gateway_order_id,
            amountPaise: Number(raced.amount_paise ?? pricePaise),
            currency: 'INR',
            keyId: this.gateway.keyId,
            reused: true,
          };
        }
      }
      throw err;
    }

    return {
      orderId: gatewayOrder.id,
      amountPaise: pricePaise,
      currency: 'INR',
      keyId: this.gateway.keyId,
      reused: false,
    };
  }
}
