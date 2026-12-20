import { describe, it, expect } from 'vitest';
import { jobFilterSchema } from '@indian-job-portal/validation';
import { JobRepository, toLiteralSearchTerm } from '../src/database/repositories/job.repository.js';

function recordingClient() {
  const calls: Array<[string, unknown[]]> = [];
  const rpcCalls: Array<[string, Record<string, unknown>]> = [];
  const query: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'ilike', 'gte', 'or', 'order', 'range']) {
    query[m] = (...args: unknown[]) => {
      calls.push([m, args]);
      return query;
    };
  }
  query['then'] = (resolve: (v: unknown) => void) => resolve({ data: [], count: 0, error: null });
  const client = {
    from: () => query,
    rpc: async (fn: string, args: Record<string, unknown>) => {
      rpcCalls.push([fn, args]);
      return { data: null, error: { message: 'force fallback' } };
    },
  };
  return { client, calls, rpcCalls };
}

describe('T2 PostgREST filter injection', () => {
  it.each(['a,id.neq.0', 'x),or(is_active.eq.false', '%', 'a_b*c{d}e\\f"g'])(
    'keyword %j cannot add filters or wildcards',
    async (keyword) => {
      const { client, calls } = recordingClient();
      const repo = new JobRepository(client as never, false);
      await repo.findMany({ keyword, city: '%' });

      const orCalls = calls.filter(([m]) => m === 'or');
      for (const [, [expr]] of orCalls) {
        // Exactly the 3 intended OR branches; user text contributes no separators or wildcards.
        expect((expr as string).split(',')).toHaveLength(3);
        expect(expr as string).not.toMatch(/%%|\(|\)|\*|_|\\|"/);
      }
      expect(calls.some(([m, args]) => m === 'eq' && args[0] === 'id')).toBe(false);
      expect(calls.filter(([m]) => m === 'eq').map(([, a]) => a[0])).toEqual(['is_active']);
      // City '%' is escaped to a literal, never a match-all wildcard.
      const ilikes = calls.filter(([m]) => m === 'ilike');
      expect(ilikes).toHaveLength(1);
      expect(ilikes[0]![1]).toEqual(['city', '\\%']);
    },
  );

  it('sanitiser keeps ordinary terms', () => {
    expect(toLiteralSearchTerm('  Node.js developer ')).toBe('Node.js developer');
    expect(toLiteralSearchTerm('a,id.neq.0')).toBe('a id.neq.0');
  });

  it('validation bounds keyword/city length and limit', () => {
    expect(jobFilterSchema.safeParse({ keyword: 'x'.repeat(101) }).success).toBe(false);
    expect(jobFilterSchema.safeParse({ city: 'x'.repeat(101) }).success).toBe(false);
    expect(jobFilterSchema.safeParse({ limit: 1000 }).success).toBe(false);
    expect(jobFilterSchema.parse({ keyword: '  plumber ' }).keyword).toBe('plumber');
  });

  it('city with underscore: raw for exact-match RPC, escaped only for ILIKE fallback', async () => {
    const { client, calls, rpcCalls } = recordingClient();
    const repo = new JobRepository(client as never, false);
    await repo.findMany({ city: 'Jabalpur_123' });

    // search_jobs uses LOWER(city) = LOWER(p_city): an escaped value would match nothing.
    expect(rpcCalls[0]![1]['p_city']).toBe('Jabalpur_123');
    expect(calls.find(([m]) => m === 'ilike')![1]).toEqual(['city', 'Jabalpur\\_123']);
  });
});

it('JOB-02 scopes experience and posting date before pagination', async () => {
  const { client, calls, rpcCalls } = recordingClient();
  const repo = new JobRepository(client as never, false);
  const filters = jobFilterSchema.parse({ experienceLevel: 'Fresher', postedDays: '7' });
  await repo.findMany(filters);
  expect(rpcCalls).toHaveLength(0);
  expect(calls).toContainEqual(['eq', ['experience_level', 'Fresher']]);
  expect(calls).toContainEqual(['gte', ['created_at', expect.any(String)]]);
  expect(jobFilterSchema.safeParse({ postedDays: '0' }).success).toBe(false);
});
