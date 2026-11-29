export interface SampledQueueMetric {
  queue: string;
  waiting: number;
  active: number;
  failed: number;
  delayed: number;
  stalled: number;
  oldestWaitingAgeSeconds: number;
}

export interface WorkerObservabilitySnapshot {
  event: 'worker.metrics.sample';
  timestamp: string;
  uptimeSeconds: number;
  memoryRssMb: number;
  redisErrors: number;
  queues: SampledQueueMetric[];
}

export interface ObservableQueueLike {
  name: string;
  getJobCounts: (...types: string[]) => Promise<Record<string, number>>;
  getWaiting?: (start: number, end: number) => Promise<Array<{ timestamp?: number }>>;
}

export function resolveSampleIntervalMs(env: Record<string, string | undefined> = process.env): number {
  // Default 300s (5m) keeps 10-queue sampling under ~0.6% of Upstash 500k/day Free budget (INFRA-14).
  const raw = Number(env['METRICS_SAMPLE_INTERVAL_MS'] ?? 300_000);
  if (!Number.isFinite(raw)) return 300_000;
  // Enforce 60s-900s bounds so we never poll Redis at high frequency
  return Math.max(60_000, Math.min(900_000, Math.round(raw)));
}

export class WorkerMetricsSampler {
  private redisErrors = 0;
  private stalledByQueue = new Map<string, number>();
  private lastSampleAt = 0;

  constructor(private readonly minIntervalMs: number = 30_000) {}

  recordRedisError(): void {
    this.redisErrors++;
  }

  recordStalled(queueName: string): void {
    this.stalledByQueue.set(queueName, (this.stalledByQueue.get(queueName) ?? 0) + 1);
  }

  async sample(
    queues: ObservableQueueLike[],
    nowMs = Date.now(),
    acquireLeaderLock?: () => Promise<boolean>,
  ): Promise<WorkerObservabilitySnapshot | null> {
    if (this.lastSampleAt > 0 && nowMs - this.lastSampleAt < this.minIntervalMs) {
      return null;
    }
    this.lastSampleAt = nowMs;

    if (acquireLeaderLock) {
      const isLeader = await acquireLeaderLock().catch(() => false);
      if (!isLeader) {
        return null;
      }
    }

    const queueMetrics: SampledQueueMetric[] = [];
    for (const q of queues) {
      try {
        const counts = await q.getJobCounts('waiting', 'active', 'failed', 'delayed');
        const waiting = Number(counts['waiting'] ?? 0);
        let oldestWaitingAgeSeconds = 0;

        if (waiting > 0 && typeof q.getWaiting === 'function') {
          const oldest = await q.getWaiting(0, 0);
          const first = oldest[0];
          if (first && typeof first.timestamp === 'number') {
            oldestWaitingAgeSeconds = Math.max(0, Math.round((nowMs - first.timestamp) / 1000));
          }
        }

        queueMetrics.push({
          queue: q.name,
          waiting,
          active: Number(counts['active'] ?? 0),
          failed: Number(counts['failed'] ?? 0),
          delayed: Number(counts['delayed'] ?? 0),
          stalled: this.stalledByQueue.get(q.name) ?? 0,
          oldestWaitingAgeSeconds,
        });
      } catch {
        this.recordRedisError();
      }
    }

    return {
      event: 'worker.metrics.sample',
      timestamp: new Date(nowMs).toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      memoryRssMb: Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10,
      redisErrors: this.redisErrors,
      queues: queueMetrics,
    };
  }
}

export function formatStructuredLog(snapshot: WorkerObservabilitySnapshot): string {
  // Snapshot contains only queue names, counts, ages, memory, and error counters (zero PII).
  return JSON.stringify(snapshot);
}
