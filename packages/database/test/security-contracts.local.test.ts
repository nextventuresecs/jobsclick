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
  it.each(['service_role', 'jobsclick_api'] as const)('%s rolls back a failed paid submission and charges once on retry', async (role) => {
    if (role === 'jobsclick_api') {
      // Postgres 16 gives the role creator ADMIN with SET disabled. This grant rolls back with the fixture.
      await db.query('GRANT jobsclick_api TO CURRENT_USER WITH SET TRUE');
    }
    const seekerId = randomUUID();
    const employerId = randomUUID();
    const firstJob = randomUUID();
    const targetJob = randomUUID();
    const occupiedId = randomUUID();
    const applicationId = randomUUID();
    await db.query(`
      INSERT INTO public.users (id, email, role, status)
      VALUES ($1, $1::uuid::text || '@example.invalid', 'job_seeker', 'active'),
             ($2, $2::uuid::text || '@example.invalid', 'employer', 'active')
    `, [seekerId, employerId]);
    await db.query(`
      INSERT INTO public.jobs (id, employer_id, title, description, city)
      VALUES ($1, $3, 'Fixture existing vacancy', 'Fixture description', 'Pune'),
             ($2, $3, 'Fixture paid vacancy', 'Fixture description', 'Pune')
    `, [firstJob, targetJob, employerId]);
    await db.query('INSERT INTO public.applications (id, job_id, applicant_id) VALUES ($1, $2, $3)',
      [occupiedId, firstJob, seekerId]);

    const submit = async (id: string) => {
      await db.query(`SET LOCAL ROLE ${role}`);
      const result = await db.query('SELECT public.rpc_submit_paid_application($1, $2, $3)',
        [id, seekerId, targetJob]);
      await db.query('RESET ROLE');
      return result;
    };
    const applications = () => db.query('SELECT id FROM public.applications WHERE job_id = $1 AND applicant_id = $2',
      [targetJob, seekerId]);
    const ledger = () => db.query('SELECT amount, reason FROM public.credit_ledgers WHERE ref_id = $1 AND user_id = $2',
      [targetJob, seekerId]);
    const balance = () => db.query<{ balance: string }>('SELECT public.rpc_get_balance($1) AS balance', [seekerId]);
    const before = await balance();

    await db.query('SAVEPOINT failed_submit');
    await expect(submit(occupiedId)).rejects.toMatchObject({ code: '23505' });
    await db.query('ROLLBACK TO SAVEPOINT failed_submit');
    expect((await applications()).rows).toEqual([]);
    expect((await ledger()).rows).toEqual([]);
    expect((await balance()).rows).toEqual(before.rows);

    await submit(applicationId);
    await db.query('SAVEPOINT duplicate_submit');
    await expect(submit(randomUUID())).rejects.toMatchObject({ code: '23505' });
    await db.query('ROLLBACK TO SAVEPOINT duplicate_submit');
    expect((await applications()).rows).toEqual([{ id: applicationId }]);
    expect((await ledger()).rows).toEqual([{ amount: -1, reason: 'application' }]);
    expect(Number((await balance()).rows[0]?.balance)).toBe(Number(before.rows[0]?.balance) - 1);
  });


  it.each(['service_role', 'jobsclick_api'] as const)('%s rejects late free submissions and records no ledger debit', async (role) => {
    if (role === 'jobsclick_api') await db.query('GRANT jobsclick_api TO CURRENT_USER WITH SET TRUE');
    const seekerId = randomUUID();
    const employerId = randomUUID();
    const jobId = randomUUID();
    await db.query(`
      INSERT INTO public.users (id, email, role, status)
      VALUES ($1, $1::uuid::text || '@example.invalid', 'job_seeker', 'active'),
             ($2, $2::uuid::text || '@example.invalid', 'employer', 'active')
    `, [seekerId, employerId]);
    await db.query(`
      INSERT INTO public.jobs (id, employer_id, title, description, city)
      VALUES ($1, $2, 'Fixture vacancy', 'Fixture description', 'Pune')
    `, [jobId, employerId]);

    const ledger = () => db.query('SELECT id, amount FROM public.credit_ledgers WHERE user_id = $1 ORDER BY id', [seekerId]);
    const before = await ledger();
    const submit = async () => {
      await db.query('SET LOCAL ROLE ' + role);
      await db.query('SELECT public.rpc_submit_free_application($1, $2, $3, now())', [randomUUID(), seekerId, jobId]);
      await db.query('RESET ROLE');
    };
    await db.query('UPDATE public.jobs SET is_active = false WHERE id = $1', [jobId]);
    await db.query('SAVEPOINT late_submission');
    await expect(submit()).rejects.toMatchObject({ message: 'JOB_NOT_ACTIVE' });
    await db.query('ROLLBACK TO SAVEPOINT late_submission');
    expect((await db.query('SELECT id FROM public.applications WHERE job_id = $1', [jobId])).rows).toEqual([]);

    await db.query('UPDATE public.jobs SET is_active = true WHERE id = $1', [jobId]);
    await submit();
    expect((await db.query('SELECT id FROM public.applications WHERE job_id = $1', [jobId])).rowCount).toBe(1);
    expect((await ledger()).rows).toEqual(before.rows);
  });

  it('limits the free application gateway to API workload roles', async () => {
    const { rows } = await db.query(`
      SELECT
        has_function_privilege('anon', signature, 'EXECUTE') AS anon,
        has_function_privilege('authenticated', signature, 'EXECUTE') AS authenticated,
        has_function_privilege('service_role', signature, 'EXECUTE') AS service,
        has_function_privilege('jobsclick_api', signature, 'EXECUTE') AS api,
        has_function_privilege('jobsclick_worker', signature, 'EXECUTE') AS worker,
        has_schema_privilege('jobsclick_api', 'private_jobs', 'USAGE') AS private_access
      FROM (VALUES ('public.rpc_submit_free_application(uuid,uuid,uuid,timestamptz)')) AS functions(signature)
    `);
    expect(rows).toEqual([{
      anon: false, authenticated: false, service: true, api: true, worker: false, private_access: false,
    }]);
  });

  it('keeps a completed dispatch terminal when a legacy worker reports a late failure', async () => {
    const id = randomUUID();
    await db.query(`
      INSERT INTO public.dispatch_outbox (id, topic, aggregate_id, status, attempts)
      VALUES ($1, 'privacy-erasure', $1, 'dispatched', 2)
    `, [id]);
    await db.query("SELECT public.rpc_fail_dispatch_outbox($1, 'late failure')", [id]);
    expect((await db.query('SELECT status FROM public.dispatch_outbox WHERE id = $1', [id])).rows)
      .toEqual([{ status: 'dispatched' }]);
  });

  it('allows only the current attempt to acknowledge a reclaimed dispatch', async () => {
    const id = randomUUID();
    await db.query(`
      INSERT INTO public.dispatch_outbox (id, topic, aggregate_id, attempts)
      VALUES ($1, 'privacy-erasure', $1, 2)
    `, [id]);

    const complete = (attempt: number) => db.query('SELECT public.rpc_complete_claimed_dispatch_outbox($1, $2) AS applied', [id, attempt]);
    const fail = (attempt: number) => db.query("SELECT public.rpc_fail_claimed_dispatch_outbox($1, $2, 'late failure') AS status", [id, attempt]);
    expect((await complete(1)).rows).toEqual([{ applied: false }]);
    expect((await fail(1)).rows).toEqual([{ status: 'stale' }]);
    expect((await complete(2)).rows).toEqual([{ applied: true }]);
    expect((await fail(2)).rows).toEqual([{ status: 'stale' }]);
    expect((await db.query('SELECT status, last_error FROM public.dispatch_outbox WHERE id = $1', [id])).rows)
      .toEqual([{ status: 'dispatched', last_error: null }]);
  });

  it('grants paid submissions only to the current and scoped API roles', async () => {
    const { rows } = await db.query(`
      SELECT has_function_privilege('anon', signature, 'EXECUTE') AS anon,
             has_function_privilege('authenticated', signature, 'EXECUTE') AS authenticated,
             has_function_privilege('service_role', signature, 'EXECUTE') AS service,
             has_function_privilege('jobsclick_api', signature, 'EXECUTE') AS api,
             has_function_privilege('jobsclick_worker', signature, 'EXECUTE') AS worker,
             has_function_privilege('jobsclick_finance', signature, 'EXECUTE') AS finance
      FROM (VALUES ('public.rpc_submit_paid_application(uuid,uuid,uuid)')) AS functions(signature)
    `);
    expect(rows).toEqual([{
      anon: false, authenticated: false, service: true, api: true, worker: false, finance: false,
    }]);

    const { rows: scope } = await db.query(`
      SELECT has_schema_privilege('jobsclick_api', 'private_payments', 'USAGE') AS private_schema,
             has_table_privilege('jobsclick_api', 'public.credit_ledgers', 'INSERT') AS ledger_insert,
             (SELECT rolbypassrls FROM pg_roles WHERE rolname = 'jobsclick_api') AS bypass_rls,
             (SELECT prosecdef FROM pg_proc
              WHERE oid = 'public.rpc_submit_paid_application(uuid,uuid,uuid)'::regprocedure) AS public_definer
    `);
    expect(scope).toEqual([{
      private_schema: false, ledger_insert: false, bypass_rls: false, public_definer: false,
    }]);
  });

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
