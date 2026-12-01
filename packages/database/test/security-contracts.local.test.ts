import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const db = new pg.Client({
  connectionString: process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
});

beforeAll(() => db.connect());
afterAll(() => db.end());
beforeEach(() => db.query('BEGIN').then(() => undefined));
afterEach(() => db.query('ROLLBACK').then(() => undefined));

describe('database defense contracts', () => {
  it('keeps modeled records immutable and denies TRUNCATE through service credentials', async () => {
    const { rows } = await db.query<{ table_name: string; event: number }>(`
      SELECT c.relname AS table_name, t.tgtype & 60 AS event
      FROM pg_trigger t
      JOIN pg_class c ON c.oid = t.tgrelid
      WHERE c.relnamespace = 'public'::regnamespace AND t.tgenabled IN ('O', 'A')
        AND NOT t.tgisinternal
        AND (t.tgname LIKE '%_immutable_%_trigger' OR t.tgfoid = 'public.prohibit_truncate_trigger()'::regprocedure)
    `);
    for (const table of ['audit_logs', 'credit_ledgers', 'alert_deliveries']) {
      expect(rows).toContainEqual({ table_name: table, event: 8 });
      expect(rows).toContainEqual({ table_name: table, event: 16 });
    }
    for (const table of ['audit_logs', 'credit_ledgers', 'alert_deliveries', 'payments',
      'institution_sponsorships', 'broadcast_campaigns', 'broadcast_deliveries']) {
      expect(rows).toContainEqual({ table_name: table, event: 32 });
    }
    const serviceGrants = await db.query(`
      SELECT c.relname FROM pg_class c
      WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
        AND has_table_privilege('service_role', c.oid, 'TRUNCATE')
    `);
    expect(serviceGrants.rows).toEqual([]);
  });

  it('keeps contact and registration data out of the public business projection', async () => {
    const { rows } = await db.query<{ column_name: string }>(`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'public_business_profiles'
    `);
    const columns = rows.map(({ column_name }) => column_name);
    expect(columns).toContain('slug');
    expect(columns).toContain('company_name');
    for (const field of ['phone', 'email', 'founder_or_director', 'udyam_number']) {
      expect(columns).not.toContain(field);
    }
  });

  it('publishes only active, unexpired jobs in the public view and search', async () => {
    const { rows: expiryColumn } = await db.query(`
      SELECT data_type FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'jobs' AND column_name = 'expiry_date'
    `);
    expect(expiryColumn).toEqual([{ data_type: 'timestamp with time zone' }]);
    const employerId = randomUUID();
    const keyword = 'contract' + employerId.slice(0, 8);
    await db.query("INSERT INTO public.users (id, email, role, status) VALUES ($1, $2, 'employer', 'active')", [employerId, employerId + '@example.invalid']);
    const { rows } = await db.query<{ public_slug: string; title: string }>(`
      INSERT INTO public.jobs (employer_id, title, description, category, city, openings, is_active, expiry_date)
      VALUES
        ($1, $2 || ' current', 'Fixture', 'technology', 'Pune', 1, true, now() + interval '1 day'),
        ($1, $2 || ' ongoing', 'Fixture', 'technology', 'Pune', 1, true, null),
        ($1, $2 || ' expired', 'Fixture', 'technology', 'Pune', 1, true, now() - interval '1 day'),
        ($1, $2 || ' inactive', 'Fixture', 'technology', 'Pune', 1, false, null)
      RETURNING public_slug, title
    `, [employerId, keyword]);
    const visibleSlugs = rows.filter(({ title }) => / (current|ongoing)$/.test(title)).map(({ public_slug }) => public_slug).sort();
    expect(visibleSlugs).toHaveLength(2);
    const views = await db.query<{ slug: string }>('SELECT slug FROM public.public_jobs WHERE slug = ANY($1)', [rows.map(({ public_slug }) => public_slug)]);
    const search = await db.query<{ slug: string }>('SELECT * FROM public.search_jobs(p_keyword := $1, p_city := $2)', [keyword, 'Pune']);
    expect(views.rows.map(({ slug }) => slug).sort()).toEqual(visibleSlugs);
    expect(search.rows.map(({ slug }) => slug).sort()).toEqual(visibleSlugs);
    expect(search.fields.map(({ name }) => name)).not.toContain('source');
  });

  it('erases seeker identity and preserves the linked ledger through the supported erasure function', async () => {
    const seekerId = randomUUID();
    const searchId = randomUUID();
    const alertId = randomUUID();
    await db.query(`
      INSERT INTO public.users (id, email, role, status) VALUES ($1, $2, 'job_seeker', 'active')
    `, [seekerId, seekerId + '@example.invalid']);
    await db.query("INSERT INTO public.job_seeker_profiles (user_id, full_name, aadhaar_last_four) VALUES ($1, 'Fixture Seeker', '1234')", [seekerId]);
    await db.query("INSERT INTO public.search_logs (id, user_id, query) VALUES ($1, $2, 'Fixture search')", [searchId, seekerId]);
    await db.query("INSERT INTO public.job_alerts (id, user_id, title) VALUES ($1, $2, 'Fixture alert')", [alertId, seekerId]);
    const ledger = () => db.query('SELECT id, amount FROM public.credit_ledgers WHERE user_id = $1 ORDER BY id', [seekerId]);
    const before = await ledger();
    expect(before.rows.length).toBeGreaterThan(0);
    const { rows: [original] } = await db.query<{ token_version: number }>('SELECT token_version FROM public.users WHERE id = $1', [seekerId]);
    await db.query('SELECT public.anonymise_user($1)', [seekerId]);
    const result = await db.query(`
      SELECT u.status, u.email, u.token_version, p.full_name, p.aadhaar_last_four
      FROM public.users u JOIN public.job_seeker_profiles p ON p.user_id = u.id
      WHERE u.id = $1
    `, [seekerId]);
    expect(result.rows).toEqual([{
      status: 'disabled', email: null, token_version: original!.token_version + 1,
      full_name: 'Deleted User', aadhaar_last_four: null,
    }]);
    expect((await ledger()).rows).toEqual(before.rows);
    const history = await db.query('SELECT user_id FROM public.search_logs WHERE id = $1', [searchId]);
    const alerts = await db.query('SELECT is_active FROM public.job_alerts WHERE id = $1', [alertId]);
    const audit = await db.query("SELECT action FROM public.audit_logs WHERE actor_id = $1 AND action = 'USER_ANONYMISED'", [seekerId]);
    expect(history.rows).toEqual([{ user_id: null }]);
    expect(alerts.rows).toEqual([{ is_active: false }]);
    expect(audit.rows).toEqual([{ action: 'USER_ANONYMISED' }]);
  });
});
