import { execFile } from 'node:child_process';
import { createServer, type RequestListener } from 'node:http';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { expect, it } from 'vitest';

const exec = promisify(execFile);
const script = fileURLToPath(new URL('./public-jobs-load.ts', import.meta.url));

async function withServer(handler: RequestListener, run: (port: number) => Promise<void>) {
  const server = createServer(handler);
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });

  try {
    const address = server.address();
    if (!address || typeof address === 'string') {
      throw new Error('Expected a loopback TCP port');
    }
    await run(address.port);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

function runLoad(port: number, requests = 1, concurrency = 1) {
  return exec(process.execPath, [
    '--experimental-strip-types',
    script,
    String(port),
    String(requests),
    String(concurrency),
  ], { timeout: 10_000 });
}

it('reads the public jobs endpoint in bounded parallel and reports completed requests', async () => {
  const paths: string[] = [];
  let active = 0;
  let peak = 0;
  await withServer((request, response) => {
    paths.push(`${request.method} ${request.url}`);
    active += 1;
    peak = Math.max(active, peak);
    setTimeout(() => {
      active -= 1;
      response.end('{"jobs":[],"total":0}');
    }, 25);
  }, async (port) => {
    // This test checks scheduling and accounting. The separate slow-response test checks the latency gate.
    const { stdout } = await runLoad(port, 5, 2).catch((error: { stdout: string }) => error);
    expect(paths).toEqual(Array(5).fill('GET /jobs?limit=20'));
    expect(peak).toBe(2);
    expect(JSON.parse(stdout)).toMatchObject({
      requests: 5,
      succeeded: 5,
      failed: 0,
      p95Ms: expect.any(Number),
    });
  });
});

it('fails when an HTTP 200 response does not contain the public jobs payload', async () => {
  await withServer((_request, response) => {
    response.end('{"error":"backend unavailable"}');
  }, async (port) => {
    const failure = await runLoad(port).catch((error: { code: number; stdout: string }) => error);
    expect(failure).toMatchObject({ code: 1 });
    expect(JSON.parse(failure.stdout)).toMatchObject({ failed: 1, passed: false });
  });
});

it('fails the latency gate on a slow successful response', async () => {
  await withServer((_request, response) => {
    setTimeout(() => response.end('{"jobs":[],"total":0}'), 550);
  }, async (port) => {
    const failure = await runLoad(port).catch((error: { code: number; stdout: string }) => error);
    expect(failure).toMatchObject({ code: 1 });
    expect(JSON.parse(failure.stdout)).toMatchObject({ succeeded: 1, failed: 0, passed: false });
  });
});

it('rejects concurrency higher than the request count before sending requests', async () => {
  let received = false;
  await withServer((_request, response) => {
    received = true;
    response.end('{"jobs":[],"total":0}');
  }, async (port) => {
    await expect(runLoad(port, 1, 2)).rejects.toMatchObject({ code: 2, stdout: '' });
  });
  expect(received).toBe(false);
});
