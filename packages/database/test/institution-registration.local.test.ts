import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = new URL(process.env.DATABASE_URL || 'postgresql://postgres:postgres@127.0.0.1:54322/postgres');
if (!['127.0.0.1', 'localhost'].includes(url.hostname)) throw new Error('Use a local fixture database');
const db = new pg.Client({ connectionString: url.href });

beforeAll(() => db.connect());
afterAll(() => db.end());

describe('institution registration database contract', () => {
  it('requires both proofs and onboarding before it atomically provisions a private profile', async () => {
    await db.query('BEGIN');
    try {
      await db.query('SET LOCAL ROLE service_role');
      const phone = '9876514202';
      const email = 'registration-fixture@example.invalid';
      const profile = { address: '1 Test Street', city: 'Indore', state: 'Madhya Pradesh', pincode: '452001' };
      const advance = async (action: string, payload = {}) => {
        const { rows } = await db.query('SELECT public.register_institution_step($1, $2, $3) AS result', [phone, action, payload]);
        return rows[0].result;
      };
      expect(await advance('complete', profile)).toEqual({ step: 'invalid' });
      expect(await advance('mobile', { consentVersion: 'v1.2-2026-10' })).toEqual({ step: 'email' });
      expect(await advance('complete', profile)).toEqual({ step: 'invalid' });
      expect(await advance('email', { email })).toEqual({ step: 'onboarding' });
      expect(await advance('email', { email: 'wrong@example.invalid' })).toEqual({ step: 'invalid' });
      expect(await advance('complete', profile)).toEqual({ step: 'invalid' });
      expect(await advance('onboarding', {
        institutionName: 'Fixture College', institutionType: 'degree_college', affiliation: 'Fixture Board', contactPerson: 'Fixture Officer',
      })).toEqual({ step: 'profile' });
      expect(await advance('mobile', { consentVersion: 'v1.2-2026-10' })).toEqual({ step: 'profile' });
      const result = await advance('complete', profile);
      expect(result).toMatchObject({ step: 'complete', userId: expect.any(String) });
      expect(await advance('complete', profile)).toEqual({ step: 'conflict' });

      await db.query('RESET ROLE');
      const { rows } = await db.query(
        `SELECT u.role, u.status, u.email, u.email_verified_at, p.is_published
         FROM public.users u JOIN public.institution_profiles p ON p.user_id = u.id WHERE u.id = $1`, [result.userId],
      );
      expect(rows).toEqual([{ role: 'intermediary', status: 'active', email, email_verified_at: expect.any(Date), is_published: false }]);
      const audit = await db.query('SELECT action FROM public.audit_logs WHERE actor_id = $1 AND action = $2', [result.userId, 'institution_registered']);
      expect(audit.rowCount).toBe(1);
    } finally {
      await db.query('ROLLBACK');
    }
  });

  it('grants the registration RPC only to the service role and keeps draft rows private', async () => {
    const { rows } = await db.query(
      `SELECT role,
          has_function_privilege(role, 'public.register_institution_step(text,text,jsonb)', 'EXECUTE') AS execute,
          has_table_privilege(role, 'public.institution_registration_drafts', 'SELECT') AS read
       FROM unnest(ARRAY['anon','authenticated','service_role']) AS role`,
    );
    expect(rows).toEqual([
      { role: 'anon', execute: false, read: false },
      { role: 'authenticated', execute: false, read: false },
      { role: 'service_role', execute: true, read: false },
    ]);
  });
});
