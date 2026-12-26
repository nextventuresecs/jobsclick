import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import crypto from 'node:crypto';

const { Pool } = pg;
const DB_URL =
  process.env['DATABASE_URL'] ||
  'postgresql://postgres:postgres@127.0.0.1:56322/postgres';

const randPhone = () => `75${Math.floor(10000000 + Math.random() * 89999999)}`;
const randSlug = () => `t${crypto.randomBytes(5).toString('hex')}w`;

describe('wallet locks, promotion guards, and deduct_credits idempotency', () => {
  let pool: pg.Pool;

  beforeAll(async () => {
    pool = new Pool({ connectionString: DB_URL, max: 25 });
  });

  afterAll(async () => {
    await pool.end();
  });

  it('Claim 1: serializes rpc_charge_application and promote_job_with_ledger on the same wallet lock so balance never goes negative', async () => {
    const userId = crypto.randomUUID();
    const jobId = crypto.randomUUID();
    await pool.query(
      `INSERT INTO public.users (id, phone, role, status, source) VALUES ($1, $2, 'employer', 'active', 'test_wallet_lock')`,
      [userId, randPhone()],
    );
    await pool.query(
      `INSERT INTO public.credit_ledgers (user_id, amount, reason) VALUES ($1, 50, 'test_seed')`,
      [userId],
    );
    await pool.query(
      `INSERT INTO public.jobs (id, employer_id, title, description, category, city, district, state, openings, is_active, expiry_date, public_slug, source)
       VALUES ($1, $2, 'Lock Race Job', 'Testing shared wallet lock.', 'white', 'Indore', 'Indore', 'Madhya Pradesh', 1, true, now() + interval '30 days', $3, 'test_wallet_lock')`,
      [jobId, userId, randSlug()],
    );

    const results = await Promise.allSettled([
      pool.query(
        `SELECT public.rpc_charge_application($1::uuid, $2::uuid) AS res`,
        [userId, jobId],
      ),
      pool.query(
        `SELECT public.promote_job_with_ledger($1::uuid, $2::uuid, 7, 50) AS res`,
        [userId, jobId],
      ),
    ]);

    const ok = results.filter((r) => r.status === 'fulfilled');
    const fail = results.filter((r) => r.status === 'rejected');

    const bal = Number(
      (await pool.query(`SELECT private_payments.get_balance($1::uuid)::int AS b`, [userId])).rows[0].b,
    );

    expect(ok).toHaveLength(1);
    expect(fail).toHaveLength(1);
    expect(String((fail[0] as PromiseRejectedResult).reason)).toContain('INSUFFICIENT_CREDITS');
    expect([0, 49]).toContain(bal);
    expect(bal).toBeGreaterThanOrEqual(0);
  });

  it('Claim 1: grant_starter_credits and settle_payment use hashtextextended advisory lock key', async () => {
    const res = await pool.query(
      `SELECT n.nspname, p.proname, pg_get_functiondef(p.oid) AS def
       FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE (n.nspname = 'public' AND p.proname = 'grant_starter_credits')
          OR (n.nspname = 'private_payments' AND p.proname = 'settle_payment')`,
    );
    expect(res.rows).toHaveLength(2);
    for (const row of res.rows) {
      expect(row.def).toContain('hashtextextended');
    }
  });

  it('Claim 2: rejects promote_job_with_ledger on inactive (closed) job with JOB_NOT_ACTIVE and no debit', async () => {
    const ownerId = crypto.randomUUID();
    const jobId = crypto.randomUUID();
    await pool.query(
      `INSERT INTO public.users (id, phone, role, status, source) VALUES ($1, $2, 'employer', 'active', 'test_promo_guard')`,
      [ownerId, randPhone()],
    );
    await pool.query(
      `INSERT INTO public.credit_ledgers (user_id, amount, reason) VALUES ($1, 50, 'test_seed')`,
      [ownerId],
    );
    await pool.query(
      `INSERT INTO public.jobs (id, employer_id, title, description, category, city, district, state, openings, is_active, expiry_date, public_slug, source)
       VALUES ($1, $2, 'Closed Job', 'Testing closed guard.', 'white', 'Indore', 'Indore', 'Madhya Pradesh', 1, false, now() + interval '30 days', $3, 'test_promo_guard')`,
      [jobId, ownerId, randSlug()],
    );

    await expect(
      pool.query(`SELECT public.promote_job_with_ledger($1::uuid, $2::uuid, 7, 50)`, [ownerId, jobId]),
    ).rejects.toThrow(/JOB_NOT_ACTIVE/);

    const bal = Number(
      (await pool.query(`SELECT private_payments.get_balance($1::uuid)::int AS b`, [ownerId])).rows[0].b,
    );
    expect(bal).toBe(50);
  });

  it('Claim 2: rejects promote_job_with_ledger on expired job with JOB_EXPIRED and no debit', async () => {
    const ownerId = crypto.randomUUID();
    const jobId = crypto.randomUUID();
    await pool.query(
      `INSERT INTO public.users (id, phone, role, status, source) VALUES ($1, $2, 'employer', 'active', 'test_promo_guard')`,
      [ownerId, randPhone()],
    );
    await pool.query(
      `INSERT INTO public.credit_ledgers (user_id, amount, reason) VALUES ($1, 50, 'test_seed')`,
      [ownerId],
    );
    await pool.query(
      `INSERT INTO public.jobs (id, employer_id, title, description, category, city, district, state, openings, is_active, expiry_date, public_slug, source)
       VALUES ($1, $2, 'Expired Job', 'Testing expired guard.', 'white', 'Indore', 'Indore', 'Madhya Pradesh', 1, true, now() - interval '1 day', $3, 'test_promo_guard')`,
      [jobId, ownerId, randSlug()],
    );

    await expect(
      pool.query(`SELECT public.promote_job_with_ledger($1::uuid, $2::uuid, 7, 50)`, [ownerId, jobId]),
    ).rejects.toThrow(/JOB_EXPIRED/);

    const bal = Number(
      (await pool.query(`SELECT private_payments.get_balance($1::uuid)::int AS b`, [ownerId])).rows[0].b,
    );
    expect(bal).toBe(50);
  });

  it('Claim 3: rejects promote_job_with_ledger for durations outside (7, 14, 30) with INVALID_DURATION and no debit', async () => {
    const ownerId = crypto.randomUUID();
    const jobId = crypto.randomUUID();
    await pool.query(
      `INSERT INTO public.users (id, phone, role, status, source) VALUES ($1, $2, 'employer', 'active', 'test_promo_dur')`,
      [ownerId, randPhone()],
    );
    await pool.query(
      `INSERT INTO public.credit_ledgers (user_id, amount, reason) VALUES ($1, 50, 'test_seed')`,
      [ownerId],
    );
    await pool.query(
      `INSERT INTO public.jobs (id, employer_id, title, description, category, city, district, state, openings, is_active, expiry_date, public_slug, source)
       VALUES ($1, $2, 'Duration Guard Job', 'Testing duration guard.', 'white', 'Indore', 'Indore', 'Madhya Pradesh', 1, true, now() + interval '30 days', $3, 'test_promo_dur')`,
      [jobId, ownerId, randSlug()],
    );

    for (const badDays of [100000, 0, 8, 31, -7]) {
      await expect(
        pool.query(`SELECT public.promote_job_with_ledger($1::uuid, $2::uuid, $3::int, 50)`, [
          ownerId,
          jobId,
          badDays,
        ]),
      ).rejects.toThrow(/INVALID_DURATION/);
    }

    const bal = Number(
      (await pool.query(`SELECT private_payments.get_balance($1::uuid)::int AS b`, [ownerId])).rows[0].b,
    );
    expect(bal).toBe(50);
  });

  it('Claim 5: rpc_deduct_credits with same idempotency key charges only once across retries and parallel calls', async () => {
    const userId = crypto.randomUUID();
    const idemKey = `idem-${crypto.randomUUID()}`;
    await pool.query(
      `INSERT INTO public.users (id, phone, role, status, source) VALUES ($1, $2, 'employer', 'active', 'test_deduct_idem')`,
      [userId, randPhone()],
    );
    await pool.query(
      `INSERT INTO public.credit_ledgers (user_id, amount, reason) VALUES ($1, 50, 'test_seed')`,
      [userId],
    );

    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        pool.query(
          `SELECT public.rpc_deduct_credits($1::uuid, 10, 'Idempotent debit test', $1::uuid, $2::text) AS res`,
          [userId, idemKey],
        ),
      ),
    );

    const entryIds = new Set(results.map((r) => r.rows[0].res.entry_id));
    expect(entryIds.size).toBe(1);

    const alreadyAppliedCount = results.filter((r) => r.rows[0].res.already_applied === true).length;
    expect(alreadyAppliedCount).toBe(9);

    const bal = Number(
      (await pool.query(`SELECT private_payments.get_balance($1::uuid)::int AS b`, [userId])).rows[0].b,
    );
    expect(bal).toBe(40);

    // Retry sequentially as well
    const retry = await pool.query(
      `SELECT public.rpc_deduct_credits($1::uuid, 10, 'Idempotent debit test', $1::uuid, $2::text) AS res`,
      [userId, idemKey],
    );
    expect(retry.rows[0].res.already_applied).toBe(true);
    expect(retry.rows[0].res.remaining_balance).toBe(40);
    expect(retry.rows[0].res.entry_id).toBe([...entryIds][0]);
  });

  it('seeds duration-tiered promotion prices (7d=50, 14d=90, 30d=160) in credit_action_costs', async () => {
    const res = await pool.query(
      `SELECT action, cost FROM public.credit_action_costs
       WHERE action IN ('feature_job_7d', 'feature_job_14d', 'feature_job_30d')
       ORDER BY cost`,
    );
    expect(res.rows).toEqual([
      { action: 'feature_job_7d', cost: 50 },
      { action: 'feature_job_14d', cost: 90 },
      { action: 'feature_job_30d', cost: 160 },
    ]);
  });

  it('grants EXECUTE on wallet/promotion RPCs to service_role and jobsclick_api, denying anon and authenticated', async () => {
    const fns = [
      'public.promote_job_with_ledger(uuid, uuid, integer, integer)',
      'public.unlock_contact_with_ledger(uuid, uuid, integer)',
      'public.rpc_deduct_credits(uuid, integer, text, uuid, text)',
      'public.rpc_charge_application(uuid, uuid)',
      'public.rpc_submit_paid_application(uuid, uuid, uuid)',
      'public.rpc_get_balance(uuid)',
    ];
    for (const fn of fns) {
      const privs = await pool.query(
        `SELECT
           has_function_privilege('service_role', $1, 'EXECUTE') AS service_role,
           has_function_privilege('jobsclick_api', $1, 'EXECUTE') AS jobsclick_api,
           has_function_privilege('anon', $1, 'EXECUTE') AS anon,
           has_function_privilege('authenticated', $1, 'EXECUTE') AS authenticated`,
        [fn],
      );
      expect(privs.rows[0], fn).toEqual({
        service_role: true,
        jobsclick_api: true,
        anon: false,
        authenticated: false,
      });
    }
  });

  it('executes wallet and promotion RPCs directly as SET LOCAL ROLE jobsclick_api without private_payments schema USAGE', async () => {
    const client = await pool.connect();
    const userId = crypto.randomUUID();
    const jobId = crypto.randomUUID();
    try {
      await client.query('BEGIN');
      await client.query('GRANT jobsclick_api TO CURRENT_USER WITH SET TRUE');
      await client.query(
        `INSERT INTO public.users (id, phone, role, status, source) VALUES ($1, $2, 'employer', 'active', 'test_api_role_exec')`,
        [userId, randPhone()],
      );
      await client.query(
        `INSERT INTO public.credit_ledgers (user_id, amount, reason) VALUES ($1, 100, 'test_seed')`,
        [userId],
      );
      await client.query(
        `INSERT INTO public.jobs (id, employer_id, title, description, category, city, district, state, openings, is_active, expiry_date, public_slug, source)
         VALUES ($1, $2, 'API Role Exec Job', 'Verifying real jobsclick_api execution.', 'white', 'Indore', 'Indore', 'Madhya Pradesh', 1, true, now() + interval '30 days', $3, 'test_api_role_exec')`,
        [jobId, userId, randSlug()],
      );

      await client.query('SET LOCAL ROLE jobsclick_api');

      const schemaPriv = await client.query(
        `SELECT has_schema_privilege('jobsclick_api', 'private_payments', 'USAGE') AS has_usage`,
      );
      expect(schemaPriv.rows[0].has_usage).toBe(false);

      const bal1 = await client.query(`SELECT public.rpc_get_balance($1::uuid)::int AS b`, [userId]);
      expect(bal1.rows[0].b).toBe(100);

      const deduct = await client.query(
        `SELECT public.rpc_deduct_credits($1::uuid, 10, 'API role deduct', $1::uuid, $2::text) AS res`,
        [userId, `api-role-${crypto.randomUUID()}`],
      );
      expect(deduct.rows[0].res.remaining_balance).toBe(90);

      const charge = await client.query(
        `SELECT public.rpc_charge_application($1::uuid, $2::uuid) AS res`,
        [userId, jobId],
      );
      expect(charge.rows[0].res.balance).toBe(89);

      const promo = await client.query(
        `SELECT public.promote_job_with_ledger($1::uuid, $2::uuid, 7, NULL) AS res`,
        [userId, jobId],
      );
      expect(promo.rows[0].res.cost).toBe(50);
      expect(promo.rows[0].res.remaining_balance).toBe(39);

      const bal2 = await client.query(`SELECT public.rpc_get_balance($1::uuid)::int AS b`, [userId]);
      expect(bal2.rows[0].b).toBe(39);
    } finally {
      await client.query('ROLLBACK').catch(() => {});
      client.release();
    }
  });

  it('promote_job_with_ledger enforces DB credit_action_costs price and rejects PRICE_MISMATCH with 0 debit', async () => {
    const ownerId = crypto.randomUUID();
    const jobId = crypto.randomUUID();
    await pool.query(
      `INSERT INTO public.users (id, phone, role, status, source) VALUES ($1, $2, 'employer', 'active', 'test_promo_price')`,
      [ownerId, randPhone()],
    );
    await pool.query(
      `INSERT INTO public.credit_ledgers (user_id, amount, reason) VALUES ($1, 100, 'test_seed')`,
      [ownerId],
    );
    await pool.query(
      `INSERT INTO public.jobs (id, employer_id, title, description, category, city, district, state, openings, is_active, expiry_date, public_slug, source)
       VALUES ($1, $2, 'Price Guard Job', 'Testing DB price authority.', 'white', 'Indore', 'Indore', 'Madhya Pradesh', 1, true, now() + interval '30 days', $3, 'test_promo_price')`,
      [jobId, ownerId, randSlug()],
    );

    await expect(
      pool.query(`SELECT public.promote_job_with_ledger($1::uuid, $2::uuid, 7, 1)`, [ownerId, jobId]),
    ).rejects.toThrow(/PRICE_MISMATCH/);

    const balAfterTamper = Number(
      (await pool.query(`SELECT private_payments.get_balance($1::uuid)::int AS b`, [ownerId])).rows[0].b,
    );
    expect(balAfterTamper).toBe(100);

    // Omitting p_cost (NULL) charges authoritative DB price (50 for 7d)
    const ok = await pool.query(
      `SELECT public.promote_job_with_ledger($1::uuid, $2::uuid, 7, NULL) AS res`,
      [ownerId, jobId],
    );
    expect(ok.rows[0].res.cost).toBe(50);
    expect(ok.rows[0].res.remaining_balance).toBe(50);
  });

  it('promote_job_with_ledger rejects featured_until past jobs.expiry_date with PROMOTION_EXCEEDS_EXPIRY and 0 debit', async () => {
    const ownerId = crypto.randomUUID();
    const jobId = crypto.randomUUID();
    await pool.query(
      `INSERT INTO public.users (id, phone, role, status, source) VALUES ($1, $2, 'employer', 'active', 'test_promo_expiry_cap')`,
      [ownerId, randPhone()],
    );
    await pool.query(
      `INSERT INTO public.credit_ledgers (user_id, amount, reason) VALUES ($1, 200, 'test_seed')`,
      [ownerId],
    );
    await pool.query(
      `INSERT INTO public.jobs (id, employer_id, title, description, category, city, district, state, openings, is_active, expiry_date, public_slug, source)
       VALUES ($1, $2, 'Short Expiry Job', 'Expires in 2 days.', 'white', 'Indore', 'Indore', 'Madhya Pradesh', 1, true, now() + interval '2 days', $3, 'test_promo_expiry_cap')`,
      [jobId, ownerId, randSlug()],
    );

    await expect(
      pool.query(`SELECT public.promote_job_with_ledger($1::uuid, $2::uuid, 7, 50)`, [ownerId, jobId]),
    ).rejects.toThrow(/PROMOTION_EXCEEDS_EXPIRY/);

    const bal = Number(
      (await pool.query(`SELECT private_payments.get_balance($1::uuid)::int AS b`, [ownerId])).rows[0].b,
    );
    expect(bal).toBe(200);
  });

  it('removes legacy flat feature_job row from credit_action_costs', async () => {
    const res = await pool.query(
      `SELECT action FROM public.credit_action_costs WHERE action = 'feature_job'`,
    );
    expect(res.rows).toEqual([]);
  });
});
