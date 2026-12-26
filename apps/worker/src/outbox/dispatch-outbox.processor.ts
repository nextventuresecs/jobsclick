import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Job, Queue } from 'bullmq';
import type { Database } from '@indian-job-portal/database';
import { DEFAULT_BULLMQ_RETRY_OPTIONS, isStrictEnv } from '@indian-job-portal/validation';
import { captureException, captureMessage } from '../config/sentry.js';
import { INSTITUTION_EVIDENCE_CLEANUP_JOB } from '../config/scheduler-matrix.js';

export interface DispatchOutboxEntry {
  id: string;
  topic: 'privacy-erasure' | 'bulk-import' | 'invite-wave';
  aggregate_id: string;
  payload: Record<string, unknown>;
  attempts: number;
  max_attempts: number;
  created_at: string;
}

export interface DispatchOutboxMetrics {
  pending_count: number;
  dead_count: number;
  oldest_pending_age_seconds: number;
}

export interface DispatchOutboxJobResult {
  processed: number;
  dispatched: number;
  failed: number;
  dead: number;
  oldestPendingAgeSeconds: number;
}

export async function cleanOrphanedInstitutionEvidence(
  supabase: SupabaseClient<Database>,
): Promise<{ deleted: number }> {
  const { data: paths, error: claimError } = await supabase.rpc('claim_orphaned_institution_evidence');
  if (claimError || !paths) throw new Error('INSTITUTION_EVIDENCE_CLEANUP_CLAIM_FAILED');
  if (paths.length === 0) return { deleted: 0 };
  const { data: deleted, error } = await supabase.storage.from('institution-onboarding-evidence').remove(paths);
  if (error || !deleted) throw new Error('INSTITUTION_EVIDENCE_CLEANUP_DELETE_FAILED');
  return { deleted: deleted.length };
}

export interface DispatchTargetQueues {
  bulkImportQueue: Pick<Queue, 'add'>;
  inviteWaveQueue: Pick<Queue, 'add'>;
  privacyErasureQueue: Pick<Queue, 'add'>;
}

export class DispatchOutboxService {
  constructor(
    private readonly supabase: SupabaseClient<Database>,
    private readonly queues: DispatchTargetQueues,
  ) {}

  async processBatch(limit = 20): Promise<DispatchOutboxJobResult> {
    const { data: pending, error } = await this.supabase.rpc('rpc_claim_dispatch_outbox', {
      p_limit: limit,
    });

    if (error || !pending) {
      throw new Error(`DISPATCH_OUTBOX_CLAIM_FAILED: ${error?.message ?? 'no data'}`);
    }

    let dispatched = 0;
    let failed = 0;
    let dead = 0;

    for (const row of pending as unknown as DispatchOutboxEntry[]) {
      try {
        await this.enqueueEntry(row);
        const { error: completeErr } = await this.supabase.rpc('rpc_complete_dispatch_outbox', {
          p_id: row.id,
        });
        if (completeErr) {
          throw new Error(`DISPATCH_OUTBOX_COMPLETE_FAILED: ${completeErr.message}`);
        }
        dispatched++;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const { data: nextStatus } = await this.supabase.rpc('rpc_fail_dispatch_outbox', {
          p_id: row.id,
          p_error: msg,
        });
        if (nextStatus === 'dead') {
          dead++;
          captureMessage(
            `Dispatch outbox entry ${row.id} (${row.topic}) moved to DEAD after max attempts`,
            'error',
          );
        } else {
          failed++;
        }
        captureException(err, { outboxId: row.id, topic: row.topic, aggregateId: row.aggregate_id });
      }
    }

    const metrics = await this.collectMetrics();
    return {
      processed: pending.length,
      dispatched,
      failed,
      dead,
      oldestPendingAgeSeconds: metrics.oldest_pending_age_seconds,
    };
  }

  private async enqueueEntry(entry: DispatchOutboxEntry): Promise<void> {
    const jobId = entry.id;
    switch (entry.topic) {
      case 'privacy-erasure':
        await this.queues.privacyErasureQueue.add('erase-user', entry.payload, {
          ...DEFAULT_BULLMQ_RETRY_OPTIONS,
          jobId,
          deduplication: { id: `erasure-${entry.aggregate_id}` },
        });
        return;
      case 'bulk-import':
        await this.queues.bulkImportQueue.add('bulk-import', entry.payload, {
          ...DEFAULT_BULLMQ_RETRY_OPTIONS,
          jobId,
        });
        return;
      case 'invite-wave':
        await this.queues.inviteWaveQueue.add('invite-wave', entry.payload, {
          ...DEFAULT_BULLMQ_RETRY_OPTIONS,
          jobId,
        });
        return;
      default:
        throw new Error(`UNSUPPORTED_OUTBOX_TOPIC: ${String(entry.topic)}`);
    }
  }

  async collectMetrics(): Promise<DispatchOutboxMetrics> {
    const { data, error } = await this.supabase.rpc('rpc_dispatch_outbox_metrics');
    if (error || !data || data.length === 0) {
      return { pending_count: 0, dead_count: 0, oldest_pending_age_seconds: 0 };
    }
    const row = data[0];
    if (!row) {
      return { pending_count: 0, dead_count: 0, oldest_pending_age_seconds: 0 };
    }
    const metrics: DispatchOutboxMetrics = {
      pending_count: Number(row.pending_count ?? 0),
      dead_count: Number(row.dead_count ?? 0),
      oldest_pending_age_seconds: Number(row.oldest_pending_age_seconds ?? 0),
    };
    if (metrics.oldest_pending_age_seconds > 300) {
      captureMessage(
        `Alert: dispatch_outbox oldest pending age=${Math.round(metrics.oldest_pending_age_seconds)}s (pending=${metrics.pending_count})`,
        'warning',
      );
    }
    return metrics;
  }
}

export function createDispatchOutboxProcessor(
  queues: DispatchTargetQueues,
  customSupabase?: SupabaseClient<Database>,
) {
  let cachedService: DispatchOutboxService | null = null;
  let supabase = customSupabase;

  const getService = (): DispatchOutboxService => {
    if (cachedService) return cachedService;
    if (customSupabase) {
      cachedService = new DispatchOutboxService(customSupabase, queues);
      return cachedService;
    }

    const strict = isStrictEnv();
    const rawUrl = process.env['SUPABASE_URL']?.trim();
    const rawKey = (process.env['SUPABASE_SERVICE_ROLE_KEY'] || process.env['SUPABASE_KEY'])?.trim();

    if (strict && (!rawUrl || !rawKey)) {
      throw new Error(
        'Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY for dispatch outbox processor in strict environment',
      );
    }

    const supabaseUrl = rawUrl || 'http://127.0.0.1:54321';
    const supabaseKey = rawKey || '';
    supabase = createClient<Database>(supabaseUrl, supabaseKey);
    cachedService = new DispatchOutboxService(supabase, queues);
    return cachedService;
  };

  return async function dispatchOutboxProcessor(
    job: Job<{ batchLimit?: number }>,
  ): Promise<DispatchOutboxJobResult | { deleted: number }> {
    const service = getService();
    if (job.name === INSTITUTION_EVIDENCE_CLEANUP_JOB && supabase) {
      return cleanOrphanedInstitutionEvidence(supabase);
    }
    return service.processBatch(job.data?.batchLimit ?? 20);
  };
}
