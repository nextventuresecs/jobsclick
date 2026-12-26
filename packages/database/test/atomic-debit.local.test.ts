import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import crypto from 'node:crypto';

const { Pool } = pg;
const DB_URL =
  process.env['DATABASE_URL'] ||
  'postgresql://postgres:postgres@127.0.0.1:54322/postgres';

describe('atomic debit RPC concurrency (balance 10, cost 10, 20 parallel)', () => {
  let pool: pg.Pool;
  let userId: string;

  beforeAll(async () => {
    pool = new Pool({ connectionString: DB_URL, max: 25 });
    userId = crypto.randomUUID();
    const phone = `79${Math.floor(10000000 + Math.random() * 89999999)}`;
    await pool.query(
      `INSERT INTO public.users (id, phone, role, status, source)
       VALUES ($1, $2, 'employer', 'active', 'test_atomic_debit')`,
      [userId, phone],
    );
    await pool.query(
      `INSERT INTO public.credit_ledgers (user_id, amount, reason)
       VALUES ($1, 10, 'starter_credit')`,
      [userId],
    );
  });

  afterAll(async () => {
    await pool.end();
  });

  it('allows exactly 1 of 20 parallel debits of 10 on balance 10, ending at balance 0', async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 20 }, (_, i) =>
        pool.query(
          `SELECT public.rpc_deduct_credits($1::uuid, 10, $2, $1::uuid) AS res`,
          [userId, `Featured job test ${i}`],
        ),
      ),
    );

    const succeeded = results.filter((r) => r.status === 'fulfilled');
    const failed = results.filter((r) => r.status === 'rejected');

    expect(succeeded).toHaveLength(1);
    expect(failed).toHaveLength(19);
    for (const f of failed) {
      expect(String((f as PromiseRejectedResult).reason)).toContain('INSUFFICIENT_CREDITS');
    }

    const balRes = await pool.query(
      `SELECT private_payments.get_balance($1::uuid)::int AS bal`,
      [userId],
    );
    expect(balRes.rows[0].bal).toBe(0);
  });
});
