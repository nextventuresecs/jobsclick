import { Agent, get, type IncomingMessage } from 'node:http';

// JOB-02 / PRD §7: Measure the public jobs API on a disposable local instance.
const MAX_REQUESTS = 100_000;
const MAX_CONCURRENCY = 4_000;
const P95_LIMIT_MS = 500;
const REQUEST_TIMEOUT_MS = 5_000;

function integer(value: string | undefined, max: number): number {
  const number = value && /^\d+$/.test(value) ? Number(value) : 0;
  return number >= 1 && number <= max ? number : 0;
}

async function sample(url: string, agent: Agent): Promise<number | null> {
  const start = performance.now();
  try {
    const response = await new Promise<IncomingMessage>((resolve, reject) => {
      get(url, {
        agent,
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      }, resolve).once('error', reject);
    });
    if (response.statusCode !== 200) {
      response.destroy();
      return null;
    }

    let json = '';
    for await (const chunk of response.setEncoding('utf8')) {
      json += chunk;
    }
    const body: unknown = JSON.parse(json);
    if (!body || typeof body !== 'object' || !('jobs' in body) || !Array.isArray(body.jobs)) {
      return null;
    }

    return performance.now() - start;
  } catch {
    return null;
  }
}

async function main(args: string[]) {
  const port = integer(args[0], 65_535);
  const requests = integer(args[1], MAX_REQUESTS);
  const concurrency = integer(args[2], Math.min(requests, MAX_CONCURRENCY));
  if (args.length !== 3 || !port || !requests || !concurrency) {
    process.stderr.write('Usage: node --experimental-strip-types tests/perf/public-jobs-load.ts <local-port> <requests> <concurrency>\n');
    process.exitCode = 2;
    return;
  }

  const url = `http://127.0.0.1:${port}/jobs?limit=20`;
  const latencies: number[] = [];
  // A dedicated agent keeps loopback requests independent of the global proxy settings.
  const agent = new Agent({ keepAlive: true });
  try {
    await Promise.all(Array.from({ length: concurrency }, async (_, worker) => {
      for (let index = worker; index < requests; index += concurrency) {
        const duration = await sample(url, agent);
        if (duration !== null) {
          latencies.push(duration);
        }
      }
    }));
  } finally {
    agent.destroy();
  }

  latencies.sort((left, right) => left - right);
  const p95 = latencies[Math.ceil(latencies.length * 0.95) - 1] ?? null;
  const failed = requests - latencies.length;
  const passed = failed === 0 && p95 !== null && p95 < P95_LIMIT_MS;
  process.stdout.write(JSON.stringify({
    requests,
    concurrency,
    succeeded: latencies.length,
    failed,
    p95Ms: p95,
    p95LimitMs: P95_LIMIT_MS,
    passed,
  }) + '\n');
  process.exitCode = passed ? 0 : 1;
}

void main(process.argv.slice(2));
