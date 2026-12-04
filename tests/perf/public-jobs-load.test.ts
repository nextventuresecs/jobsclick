import { execFile } from 'node:child_process';
import { createServer, type RequestListener, type Server } from 'node:http';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { expect, it } from 'vitest';

const exec = promisify(execFile);
const script = fileURLToPath(new URL('./public-jobs-load.ts', import.meta.url));

async function withServer(handler: RequestListener, run: (port: number, server: Server) => Promise<void>) {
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
    await run(address.port, server);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

function runLoad(
  port: number,
  requests = 1,
  concurrency = 1,
  options: { env?: NodeJS.ProcessEnv; fixedClock?: boolean } = {},
) {
  // Keep pass/fail deterministic under CI contention while exercising the real socket.
  const clock = 'data:text/javascript,Object.defineProperty(performance,"now",{value:()=>0})';
  return exec(process.execPath, [
    '--experimental-strip-types',
    ...(options.fixedClock ? ['--import', clock] : []),
    script,
    String(port),
    String(requests),
    String(concurrency),
  ], { timeout: 10_000, env: { ...process.env, ...options.env } });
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
    // The slow-response test exercises the real clock and latency gate.
    const { stdout } = await runLoad(port, 5, 2, { fixedClock: true });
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

it('exits with status 0 and reports a passing load check', async () => {
  await withServer((_request, response) => {
    response.end('{"jobs":[],"total":0}');
  }, async (port) => {
    // execFile rejects on nonzero status.
    const { stdout } = await runLoad(port, 1, 1, { fixedClock: true });
    expect(JSON.parse(stdout)).toMatchObject({ succeeded: 1, failed: 0, passed: true });
  });
});

it('contacts the loopback API directly even with an environment proxy enabled', async () => {
  let proxyRequests = 0;
  const targetPaths: Array<string | undefined> = [];

  await withServer((_request, response) => {
    proxyRequests += 1;
    response.writeHead(502).end();
  }, async (proxyPort, proxy) => {
    proxy.on('connect', (_request, socket) => {
      proxyRequests += 1;
      socket.end('HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\nConnection: close\r\n\r\n');
    });
    const proxyUrl = `http://127.0.0.1:${proxyPort}`;

    await withServer((request, response) => {
      targetPaths.push(request.url);
      response.end('{"jobs":[],"total":0}');
    }, async (port) => {
      const { stdout } = await runLoad(port, 1, 1, {
        fixedClock: true,
        env: {
          NODE_USE_ENV_PROXY: '1',
          HTTP_PROXY: proxyUrl,
          http_proxy: proxyUrl,
          NO_PROXY: '',
          no_proxy: '',
        },
      });
      expect(proxyRequests).toBe(0);
      expect(targetPaths).toEqual(['/jobs?limit=20']);
      expect(JSON.parse(stdout)).toMatchObject({ succeeded: 1, failed: 0, passed: true });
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
