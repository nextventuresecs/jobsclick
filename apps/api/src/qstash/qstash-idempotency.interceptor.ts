import {
  CallHandler,
  ExecutionContext,
  Inject,
  Injectable,
  Logger,
  NestInterceptor,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@indian-job-portal/database';
import { Observable, of, throwError } from 'rxjs';
import { catchError, mergeMap } from 'rxjs/operators';
import { isStrictEnv } from '@indian-job-portal/validation';
import { QueueService } from '../queue/queue.service.js';
import { SUPABASE_CLIENT } from '../database/supabase.provider.js';

const LOCK_TTL_SECONDS = 30;
const COMPLETED_TTL_SECONDS = 86400;

/**
 * Provides replay and concurrent-delivery idempotency for QStash webhooks
 * keyed by the `upstash-message-id` header (INFRA-06 / INFRA-15).
 *
 * - When `QSTASH_POSTGRES_IDEMPOTENCY=true`, uses durable `public.qstash_deliveries`
 *   in Postgres (`claim_qstash_delivery` / `complete_qstash_delivery`).
 * - Otherwise uses interim queue-Redis keys (only safe when eviction is verified OFF).
 * - Mandatory invariant: NO QStash handler may return 2xx until the idempotency
 *   record is marked `completed` (throws 503 if persistence fails).
 */
@Injectable()
export class QstashIdempotencyInterceptor implements NestInterceptor {
  private readonly logger = new Logger(QstashIdempotencyInterceptor.name);

  constructor(
    @Optional() @Inject(QueueService) private readonly queueService?: QueueService,
    @Optional() @Inject(SUPABASE_CLIENT) private readonly supabase?: SupabaseClient<Database>,
  ) {}

  private usePostgresStore(): boolean {
    const flag = process.env['QSTASH_POSTGRES_IDEMPOTENCY'];
    return (flag === 'true' || flag === '1') && Boolean(this.supabase && typeof this.supabase.rpc === 'function');
  }

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const req = context.switchToHttp().getRequest<FastifyRequest>();
    const rawMsgId = req.headers['upstash-message-id'];
    const messageId = Array.isArray(rawMsgId) ? rawMsgId[0]?.trim() : rawMsgId?.trim();

    if (!messageId) {
      return next.handle();
    }

    if (this.usePostgresStore()) {
      return this.interceptWithPostgres(messageId, next);
    }

    return this.interceptWithRedis(messageId, next);
  }

  private async interceptWithPostgres(messageId: string, next: CallHandler): Promise<Observable<unknown>> {
    const rpc = this.supabase!.rpc as unknown as (
      fn: string,
      args: Record<string, unknown>,
    ) => Promise<{ data: unknown; error: { message: string } | null }>;

    const { data, error } = await rpc('claim_qstash_delivery', {
      p_message_id: messageId,
      p_lock_seconds: LOCK_TTL_SECONDS,
    });

    if (error) {
      this.logger.warn(`QStash Postgres idempotency claim failed for ${messageId}`);
      throw new ServiceUnavailableException({ code: 'QSTASH_IDEMPOTENCY_UNAVAILABLE' });
    }

    const row = Array.isArray(data) ? (data[0] as { claim_state?: string; cached_result?: unknown } | undefined) : undefined;
    if (row?.claim_state === 'completed') {
      return of(row.cached_result ?? { duplicate: true, messageId, status: 'already_processed' });
    }
    if (row?.claim_state === 'in_flight') {
      throw new ServiceUnavailableException({ code: 'QSTASH_DELIVERY_IN_FLIGHT' });
    }

    return next.handle().pipe(
      mergeMap(async (result) => {
        const { data: ok, error: compErr } = await rpc('complete_qstash_delivery', {
          p_message_id: messageId,
          p_result: (result ?? { ok: true }) as Record<string, unknown>,
        });
        if (compErr || !ok) {
          await rpc('release_qstash_delivery', { p_message_id: messageId }).catch(() => undefined);
          throw new ServiceUnavailableException({ code: 'QSTASH_IDEMPOTENCY_UNAVAILABLE' });
        }
        return result;
      }),
      catchError((err: unknown) => {
        void rpc('release_qstash_delivery', { p_message_id: messageId }).catch(() => undefined);
        return throwError(() => err);
      }),
    );
  }

  private async interceptWithRedis(messageId: string, next: CallHandler): Promise<Observable<unknown>> {
    if (!this.queueService) {
      if (isStrictEnv()) {
        throw new ServiceUnavailableException({ code: 'QSTASH_IDEMPOTENCY_UNAVAILABLE' });
      }
      return next.handle();
    }

    const redis = this.queueService.connection;
    const doneKey = `qstash:done:${messageId}`;
    const lockKey = `qstash:lock:${messageId}`;

    try {
      const existing = await redis.get(doneKey);
      if (existing !== null) {
        try {
          return of(JSON.parse(existing));
        } catch {
          return of({ duplicate: true, messageId, status: 'already_processed' });
        }
      }

      const locked = await redis.set(lockKey, '1', 'EX', LOCK_TTL_SECONDS, 'NX');
      if (locked !== 'OK') {
        throw new ServiceUnavailableException({ code: 'QSTASH_DELIVERY_IN_FLIGHT' });
      }
    } catch (err) {
      if (err instanceof ServiceUnavailableException) {
        throw err;
      }
      this.logger.warn(`QStash idempotency Redis check failed for ${messageId}`);
      if (isStrictEnv()) {
        throw new ServiceUnavailableException({ code: 'QSTASH_IDEMPOTENCY_UNAVAILABLE' });
      }
      return next.handle();
    }

    return next.handle().pipe(
      mergeMap(async (result) => {
        try {
          const serialized = JSON.stringify(result ?? { ok: true });
          await redis.set(doneKey, serialized, 'EX', COMPLETED_TTL_SECONDS);
          await redis.del(lockKey).catch(() => undefined);
          return result;
        } catch {
          await redis.del(lockKey).catch(() => undefined);
          throw new ServiceUnavailableException({ code: 'QSTASH_IDEMPOTENCY_UNAVAILABLE' });
        }
      }),
      catchError((err: unknown) => {
        void redis.del(lockKey).catch(() => undefined);
        return throwError(() => err);
      }),
    );
  }
}
