import { randomUUID } from 'node:crypto';

export interface RazorpayGateway {
  readonly keyId: string;
  createOrder(i: {
    amountPaise: number;
    receipt: string;
    notes: Record<string, string>;
  }): Promise<{ id: string }>;
  fetchPayment(
    id: string,
  ): Promise<{
    id: string;
    orderId: string;
    status: 'created' | 'authorized' | 'captured' | 'refunded' | 'failed';
    amountPaise: number;
    currency: string;
    method: string;
    amountRefundedPaise: number;
  }>;
  listOrderPayments(orderId: string): Promise<Array<{ id: string; status: string }>>;
  fetchRefund(
    id: string,
  ): Promise<{ id: string; paymentId: string; amountPaise: number; status: string }>;
}

export class FakeRazorpayGateway implements RazorpayGateway {
  readonly keyId = 'rzp_test_fixture';
  private orders = new Map<string, { id: string; amountPaise: number; receipt: string; notes: Record<string, string> }>();
  private payments = new Map<
    string,
    {
      id: string;
      orderId: string;
      status: 'created' | 'authorized' | 'captured' | 'refunded' | 'failed';
      amountPaise: number;
      currency: string;
      method: string;
      amountRefundedPaise: number;
    }
  >();
  private refunds = new Map<string, { id: string; paymentId: string; amountPaise: number; status: string }>();

  async createOrder(i: {
    amountPaise: number;
    receipt: string;
    notes: Record<string, string>;
  }): Promise<{ id: string }> {
    const id = `order_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
    this.orders.set(id, { id, amountPaise: i.amountPaise, receipt: i.receipt, notes: i.notes });
    return { id };
  }

  async fetchPayment(id: string): Promise<{
    id: string;
    orderId: string;
    status: 'created' | 'authorized' | 'captured' | 'refunded' | 'failed';
    amountPaise: number;
    currency: string;
    method: string;
    amountRefundedPaise: number;
  }> {
    const p = this.payments.get(id);
    if (!p) {
      throw new Error(`FakeRazorpayGateway: payment ${id} not found`);
    }
    return { ...p };
  }

  async listOrderPayments(orderId: string): Promise<Array<{ id: string; status: string }>> {
    const matches: Array<{ id: string; status: string }> = [];
    for (const p of this.payments.values()) {
      if (p.orderId === orderId) {
        matches.push({ id: p.id, status: p.status });
      }
    }
    return matches;
  }

  async fetchRefund(id: string): Promise<{ id: string; paymentId: string; amountPaise: number; status: string }> {
    const r = this.refunds.get(id);
    if (!r) {
      throw new Error(`FakeRazorpayGateway: refund ${id} not found`);
    }
    return { ...r };
  }

  seedOrder(order: { id: string; amountPaise: number; receipt: string; notes: Record<string, string> }): void {
    this.orders.set(order.id, order);
  }

  seedPayment(payment: {
    id: string;
    orderId: string;
    status: 'created' | 'authorized' | 'captured' | 'refunded' | 'failed';
    amountPaise: number;
    currency?: string;
    method?: string;
    amountRefundedPaise?: number;
  }): void {
    this.payments.set(payment.id, {
      currency: 'INR',
      method: 'upi',
      amountRefundedPaise: 0,
      ...payment,
    });
  }

  seedRefund(refund: { id: string; paymentId: string; amountPaise: number; status: string }): void {
    this.refunds.set(refund.id, refund);
  }

  clear(): void {
    this.orders.clear();
    this.payments.clear();
    this.refunds.clear();
  }
}

export class RazorpayHttpGateway implements RazorpayGateway {
  readonly keyId: string;
  private readonly authHeader: string;
  private readonly baseUrl = 'https://api.razorpay.com/v1';

  constructor(keyId: string, keySecret: string) {
    if (!keyId || !keySecret) {
      throw new Error('RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are required for worker Razorpay gateway');
    }
    this.keyId = keyId;
    this.authHeader = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        Authorization: this.authHeader,
        'Content-Type': 'application/json',
        ...(init?.headers || {}),
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`Razorpay API ${init?.method || 'GET'} ${path} failed (${res.status}): ${body.slice(0, 200)}`);
    }

    return (await res.json()) as T;
  }

  async createOrder(i: {
    amountPaise: number;
    receipt: string;
    notes: Record<string, string>;
  }): Promise<{ id: string }> {
    const data = await this.request<{ id: string }>('/orders', {
      method: 'POST',
      body: JSON.stringify({
        amount: i.amountPaise,
        currency: 'INR',
        receipt: i.receipt,
        notes: i.notes,
      }),
    });
    return { id: data.id };
  }

  async fetchPayment(id: string): Promise<{
    id: string;
    orderId: string;
    status: 'created' | 'authorized' | 'captured' | 'refunded' | 'failed';
    amountPaise: number;
    currency: string;
    method: string;
    amountRefundedPaise: number;
  }> {
    const p = await this.request<Record<string, unknown>>(`/payments/${encodeURIComponent(id)}`);
    return {
      id: String(p['id']),
      orderId: String(p['order_id'] ?? ''),
      status: p['status'] as 'created' | 'authorized' | 'captured' | 'refunded' | 'failed',
      amountPaise: Number(p['amount']),
      currency: String(p['currency'] ?? 'INR'),
      method: String(p['method'] ?? 'unknown'),
      amountRefundedPaise: Number(p['amount_refunded'] ?? 0),
    };
  }

  async listOrderPayments(orderId: string): Promise<Array<{ id: string; status: string }>> {
    const data = await this.request<{ items?: Array<{ id: string; status: string }> }>(
      `/orders/${encodeURIComponent(orderId)}/payments`,
    );
    return (data.items || []).map((item) => ({
      id: item.id,
      status: item.status,
    }));
  }

  async fetchRefund(id: string): Promise<{ id: string; paymentId: string; amountPaise: number; status: string }> {
    const r = await this.request<Record<string, unknown>>(`/refunds/${encodeURIComponent(id)}`);
    return {
      id: String(r['id']),
      paymentId: String(r['payment_id']),
      amountPaise: Number(r['amount']),
      status: String(r['status']),
    };
  }
}

export function createWorkerRazorpayGateway(): RazorpayGateway {
  return new RazorpayHttpGateway(
    process.env['RAZORPAY_KEY_ID'] || '',
    process.env['RAZORPAY_KEY_SECRET'] || '',
  );
}
