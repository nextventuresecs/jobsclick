import pg from 'pg';
import { randomUUID } from 'node:crypto';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';

const DATABASE_URL =
  process.env.DATABASE_URL && !process.env.DATABASE_URL.includes('pooler.supabase.com')
    ? process.env.DATABASE_URL
    : 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';

const db = new pg.Client({ connectionString: DATABASE_URL });
const createdUsers: string[] = [];

async function createTestUser(): Promise<string> {
  const id = randomUUID();
  const phone = `9${Math.floor(100000000 + Math.random() * 899999999)}`;
  await db.query(
    `INSERT INTO public.users (id, phone, role, status) VALUES ($1, $2, 'job_seeker', 'active')`,
    [id, phone],
  );
  createdUsers.push(id);
  return id;
}

async function createResumeProOrder(userId: string, orderId: string, amountPaise = 9900): Promise<string> {
  const id = randomUUID();
  await db.query(
    `INSERT INTO public.payments (id, user_id, gateway_order_id, amount_paise, amount_inr, currency, purpose, status)
     VALUES ($1, $2, $3, $4, $5, 'INR', 'resume_pro', 'created')`,
    [id, userId, orderId, amountPaise, amountPaise / 100],
  );
  return id;
}

beforeAll(async () => {
  await db.connect();
});

afterAll(async () => {
  await db.end();
});

describe('Resume Pro Entitlements (Local DB)', () => {
  it('enforces one open resume_pro order per user, settles idempotently, flags duplicates, guards refunds, and allows re-buy', async () => {
    const userId = await createTestUser();
    const order1 = `order_rpro_${randomUUID().slice(0, 12)}`;
    const payRow1 = await createResumeProOrder(userId, order1);

    // 1. Second open order blocked by partial unique index
    const dupOpenOrder = `order_rpro_${randomUUID().slice(0, 12)}`;
    await expect(createResumeProOrder(userId, dupOpenOrder)).rejects.toThrow(/idx_payments_one_open_resume_pro|duplicate key/i);

    // 2. First capture unlocks Pro
    const evt1 = `evt_${randomUUID()}`;
    const gwPay1 = `pay_${randomUUID().slice(0, 12)}`;
    const res1 = await db.query(
      `SELECT public.rpc_settle_payment($1, $2, 9900, 'INR', 'upi', $3, 'webhook') AS r`,
      [order1, gwPay1, evt1],
    );
    expect(res1.rows[0].r.status).toBe('settled');

    const ent1 = await db.query(
      `SELECT payment_id, status, tier FROM public.resume_entitlements WHERE user_id = $1`,
      [userId],
    );
    expect(ent1.rows).toEqual([{ payment_id: payRow1, status: 'active', tier: 'pro' }]);

    // 3. Duplicate webhook event is ignored
    const resDupEvt = await db.query(
      `SELECT public.rpc_settle_payment($1, $2, 9900, 'INR', 'upi', $3, 'webhook') AS r`,
      [order1, gwPay1, evt1],
    );
    expect(resDupEvt.rows[0].r.status).toBe('duplicate_event');

    // 4. Second payment while active is captured & flagged for refund without overwriting payment_id
    const order2 = `order_rpro_${randomUUID().slice(0, 12)}`;
    const payRow2 = await createResumeProOrder(userId, order2);
    const gwPay2 = `pay_${randomUUID().slice(0, 12)}`;
    const res2 = await db.query(
      `SELECT public.rpc_settle_payment($1, $2, 9900, 'INR', 'card', $3, 'webhook') AS r`,
      [order2, gwPay2, `evt_${randomUUID()}`],
    );
    expect(res2.rows[0].r.status).toBe('settled');

    const entAfterDup = await db.query(
      `SELECT payment_id, status FROM public.resume_entitlements WHERE user_id = $1`,
      [userId],
    );
    expect(entAfterDup.rows).toEqual([{ payment_id: payRow1, status: 'active' }]);

    const anomaly = await db.query(
      `SELECT kind, details->>'refund_required' AS refund_required FROM private_payments.payment_anomalies WHERE gateway_order_id = $1`,
      [order2],
    );
    expect(anomaly.rows).toEqual([{ kind: 'DUPLICATE_RESUME_PRO_PAYMENT', refund_required: 'true' }]);

    // 5. Refunding the DUPLICATE payment does NOT revoke active Pro
    await db.query(
      `SELECT public.rpc_apply_refund($1, $2, 9900, $3)`,
      [gwPay2, `rfnd_${randomUUID().slice(0, 12)}`, `evt_${randomUUID()}`],
    );
    const entStillActive = await db.query(
      `SELECT payment_id, status FROM public.resume_entitlements WHERE user_id = $1`,
      [userId],
    );
    expect(entStillActive.rows).toEqual([{ payment_id: payRow1, status: 'active' }]);
    expect(payRow2).not.toBe(payRow1);

    // 6. Refunding the GRANTING payment revokes Pro
    await db.query(
      `SELECT public.rpc_apply_refund($1, $2, 9900, $3)`,
      [gwPay1, `rfnd_${randomUUID().slice(0, 12)}`, `evt_${randomUUID()}`],
    );
    const entRevoked = await db.query(
      `SELECT payment_id, status FROM public.resume_entitlements WHERE user_id = $1`,
      [userId],
    );
    expect(entRevoked.rows).toEqual([{ payment_id: payRow1, status: 'revoked' }]);

    // 7. Re-buy after refund succeeds and grants Pro with the new payment_id
    const order3 = `order_rpro_${randomUUID().slice(0, 12)}`;
    const payRow3 = await createResumeProOrder(userId, order3);
    const gwPay3 = `pay_${randomUUID().slice(0, 12)}`;
    const res3 = await db.query(
      `SELECT public.rpc_settle_payment($1, $2, 9900, 'INR', 'upi', $3, 'webhook') AS r`,
      [order3, gwPay3, `evt_${randomUUID()}`],
    );
    expect(res3.rows[0].r.status).toBe('settled');

    const entRebought = await db.query(
      `SELECT payment_id, status FROM public.resume_entitlements WHERE user_id = $1`,
      [userId],
    );
    expect(entRebought.rows).toEqual([{ payment_id: payRow3, status: 'active' }]);
  });
});
