import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { UnauthorizedException, ServiceUnavailableException, type CallHandler, type ExecutionContext } from '@nestjs/common';
import { of, lastValueFrom } from 'rxjs';
import { QstashSignatureGuard } from '../src/qstash/qstash-signature.guard.js';
import { QstashIdempotencyInterceptor } from '../src/qstash/qstash-idempotency.interceptor.js';
import type { QueueService } from '../src/queue/queue.service.js';

function makeHttpContext(headers: Record<string, string | undefined>, rawBody = '{}'): ExecutionContext {
  const req = { headers, rawBody };
  return {
    switchToHttp: () => ({
      getRequest: () => req,
    }),
  } as unknown as ExecutionContext;
}

describe('QStash Hardening (INFRA-06 / INFRA-15)', () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe('QstashSignatureGuard', () => {
    it('disables test-bypass when APP_ENV is staging or production even if NODE_ENV=test', async () => {
      vi.stubEnv('NODE_ENV', 'test');
      vi.stubEnv('APP_ENV', 'staging');
      vi.stubEnv('QSTASH_CURRENT_SIGNING_KEY', 'sig_curr_123');
      vi.stubEnv('QSTASH_NEXT_SIGNING_KEY', 'sig_next_456');

      const guard = new QstashSignatureGuard();
      const ctx = makeHttpContext({});
      await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
    });

    it('refuses silent fallback of QSTASH_NEXT_SIGNING_KEY to currentKey in strict env', async () => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('APP_ENV', 'production');
      vi.stubEnv('QSTASH_CURRENT_SIGNING_KEY', 'sig_curr_123');
      vi.stubEnv('QSTASH_NEXT_SIGNING_KEY', '');

      const guard = new QstashSignatureGuard();
      const ctx = makeHttpContext({ 'upstash-signature': 'some.jwt.sig' });
      await expect(guard.canActivate(ctx)).rejects.toThrow(/receiver is not configured/);
    });
  });

  describe('QstashIdempotencyInterceptor (Postgres & Redis 2xx invariant)', () => {
    it('Postgres mode: deduplicates duplicate upstash-message-id and returns cached result', async () => {
      vi.stubEnv('QSTASH_POSTGRES_IDEMPOTENCY', 'true');
      const store = new Map<string, { status: string; result: unknown }>();
      const rpc = vi.fn(async (fn: string, args: Record<string, unknown>) => {
        const msgId = String(args['p_message_id']);
        if (fn === 'claim_qstash_delivery') {
          const existing = store.get(msgId);
          if (!existing) {
            store.set(msgId, { status: 'processing', result: null });
            return { data: [{ claim_state: 'claimed', cached_result: null }], error: null };
          }
          if (existing.status === 'completed') {
            return { data: [{ claim_state: 'completed', cached_result: existing.result }], error: null };
          }
          return { data: [{ claim_state: 'in_flight', cached_result: null }], error: null };
        }
        if (fn === 'complete_qstash_delivery') {
          store.set(msgId, { status: 'completed', result: args['p_result'] });
          return { data: true, error: null };
        }
        if (fn === 'release_qstash_delivery') {
          store.delete(msgId);
          return { data: null, error: null };
        }
        return { data: null, error: null };
      });

      const interceptor = new QstashIdempotencyInterceptor(undefined, { rpc } as unknown as never);
      let executions = 0;
      const next: CallHandler = {
        handle: () => {
          executions += 1;
          return of({ queued: true, jobId: 'job-1' });
        },
      };

      const ctx = makeHttpContext({ 'upstash-message-id': 'msg_pg_1' });
      const res1 = await lastValueFrom(await interceptor.intercept(ctx, next));
      const res2 = await lastValueFrom(await interceptor.intercept(ctx, next));

      expect(executions).toBe(1);
      expect(res1).toEqual({ queued: true, jobId: 'job-1' });
      expect(res2).toEqual({ queued: true, jobId: 'job-1' });
    });

    it('Postgres mode: never returns 2xx if complete_qstash_delivery fails (throws 503 and releases lock)', async () => {
      vi.stubEnv('QSTASH_POSTGRES_IDEMPOTENCY', 'true');
      const rpc = vi.fn(async (fn: string) => {
        if (fn === 'claim_qstash_delivery') {
          return { data: [{ claim_state: 'claimed', cached_result: null }], error: null };
        }
        if (fn === 'complete_qstash_delivery') {
          return { data: null, error: { message: 'db write timeout' } };
        }
        return { data: null, error: null };
      });

      const interceptor = new QstashIdempotencyInterceptor(undefined, { rpc } as unknown as never);
      const next: CallHandler = { handle: () => of({ ok: true }) };
      const ctx = makeHttpContext({ 'upstash-message-id': 'msg_pg_fail' });

      await expect(lastValueFrom(await interceptor.intercept(ctx, next))).rejects.toThrow(ServiceUnavailableException);
      expect(rpc).toHaveBeenCalledWith('release_qstash_delivery', { p_message_id: 'msg_pg_fail' });
    });

    it('Redis interim mode: never returns 2xx if persisting doneKey fails (throws 503 and deletes lock)', async () => {
      vi.stubEnv('QSTASH_POSTGRES_IDEMPOTENCY', 'false');
      const fakeRedis = {
        get: vi.fn().mockResolvedValue(null),
        set: vi
          .fn()
          .mockResolvedValueOnce('OK') // lockKey
          .mockRejectedValueOnce(new Error('OOM command not allowed')), // doneKey
        del: vi.fn().mockResolvedValue(1),
      };
      const fakeQueue = { connection: fakeRedis } as unknown as QueueService;
      const interceptor = new QstashIdempotencyInterceptor(fakeQueue);
      const next: CallHandler = { handle: () => of({ ok: true }) };
      const ctx = makeHttpContext({ 'upstash-message-id': 'msg_redis_fail' });

      await expect(lastValueFrom(await interceptor.intercept(ctx, next))).rejects.toThrow(ServiceUnavailableException);
      expect(fakeRedis.del).toHaveBeenCalledWith('qstash:lock:msg_redis_fail');
    });
  });
});
