import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import crypto from 'node:crypto';

const { Pool } = pg;
const DB_URL =
  process.env['DATABASE_URL'] ||
  'postgresql://postgres:postgres@127.0.0.1:54322/postgres';

describe('atomic feature-job & unlock-contact idempotency + ownership', () => {
  let pool: pg.Pool;
  let ownerId: string;
  let otherEmpId: string;
  let seekerId: string;
  let jobId: string;

  beforeAll(async () => {
    pool = new Pool({ connectionString: DB_URL, max: 25 });
    ownerId = crypto.randomUUID();
    otherEmpId = crypto.randomUUID();
    seekerId = crypto.randomUUID();
    jobId = crypto.randomUUID();
    const r = () => `76${Math.floor(10000000 + Math.random() * 89999999)}`;
    await pool.query(
      `INSERT INTO public.users (id, phone, role, status, source) VALUES
        ($1, $4, 'employer', 'active', 'test_atomic_feat'),
        ($2, $5, 'employer', 'active', 'test_atomic_feat'),
        ($3, $6, 'job_seeker', 'active', 'test_atomic_feat')`,
      [ownerId, otherEmpId, seekerId, r(), r(), r()],
    );
    await pool.query(
      `INSERT INTO public.credit_ledgers (user_id, amount, reason) VALUES
        ($1, 200, 'test_seed'),
        ($2, 200, 'test_seed')`,
      [ownerId, otherEmpId],
    );
    await pool.query(
      `INSERT INTO public.jobs (id, employer_id, title, description, category, city, district, state, openings, is_active, expiry_date, public_slug, source)
       VALUES ($1, $2, 'Atomic Feature Test Job', 'Testing single atomic promote + dedup.', 'white', 'Indore', 'Indore', 'Madhya Pradesh', 1, true, now() + interval '30 days', $3, 'test_atomic_feat')`,
      [jobId, ownerId, `t${crypto.randomBytes(5).toString('hex')}a`],
    );
  });

  afterAll(async () => {
    await pool.end();
  });

  it('rejects non-owner employer with FORBIDDEN_PROMOTION', async () => {
    await expect(
      pool.query(
        `SELECT public.promote_job_with_ledger($1::uuid, $2::uuid, 7, 50)`,
        [otherEmpId, jobId],
      ),
    ).rejects.toThrow(/FORBIDDEN_PROMOTION/);
  });

  it('charges an already-featured job only once across 20 parallel calls (balance 200 -> 150)', async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 20 }, () =>
        pool.query(
          `SELECT public.promote_job_with_ledger($1::uuid, $2::uuid, 7, 50) AS res`,
          [ownerId, jobId],
        ),
      ),
    );
    const ok = results.filter((x) => x.status === 'fulfilled');
    const fail = results.filter((x) => x.status === 'rejected');
    expect(ok).toHaveLength(1);
    expect(fail).toHaveLength(19);
    for (const f of fail) {
      expect(String((f as PromiseRejectedResult).reason)).toContain('JOB_ALREADY_FEATURED');
    }
    const bal = await pool.query(`SELECT private_payments.get_balance($1::uuid)::int AS b`, [ownerId]);
    expect(bal.rows[0].b).toBe(150);
    const job = await pool.query(`SELECT is_featured, featured_until FROM public.jobs WHERE id=$1`, [jobId]);
    expect(job.rows[0].is_featured).toBe(true);
    expect(new Date(job.rows[0].featured_until).getTime()).toBeGreaterThan(Date.now());
  });

  it('charges unlock_contact_with_ledger only once per (employer, seeker) across 20 parallel calls', async () => {
    const balBefore = Number(
      (await pool.query(`SELECT private_payments.get_balance($1::uuid)::int AS b`, [ownerId])).rows[0].b,
    );
    const results = await Promise.allSettled(
      Array.from({ length: 20 }, () =>
        pool.query(
          `SELECT public.unlock_contact_with_ledger($1::uuid, $2::uuid, 5) AS res`,
          [ownerId, seekerId],
        ),
      ),
    );
    const ok = results.filter((x) => x.status === 'fulfilled');
    const fail = results.filter((x) => x.status === 'rejected');
    expect(ok).toHaveLength(1);
    expect(fail).toHaveLength(19);
    for (const f of fail) {
      expect(String((f as PromiseRejectedResult).reason)).toContain('CONTACT_ALREADY_UNLOCKED');
    }
    const balAfter = Number(
      (await pool.query(`SELECT private_payments.get_balance($1::uuid)::int AS b`, [ownerId])).rows[0].b,
    );
    expect(balAfter).toBe(balBefore - 5);
  });
});
