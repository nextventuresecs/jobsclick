import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

/**
 * Parses Redis `INFO` output into a key->value map (lowercased keys).
 */
export function parseRedisInfo(infoText) {
  const result = {};
  for (const rawLine of String(infoText || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const idx = line.indexOf(':');
    if (idx <= 0) continue;
    result[line.slice(0, idx).trim().toLowerCase()] = line.slice(idx + 1).trim();
  }
  return result;
}

/**
 * Evaluates Redis eviction policy & topology against BullMQ + Auth requirements.
 * Never returns or logs raw URLs or credentials.
 */
export function evaluateRedisProviderReport({
  role,
  hostHash,
  resourceId,
  maxmemoryPolicy,
  configRestricted,
  infoMap,
  singlePrimaryOk,
  topologyError,
}) {
  const issues = [];
  const warnings = [];

  if (configRestricted) {
    warnings.push(
      'CONFIG GET maxmemory-policy is restricted by provider; REQUIRES HUMAN ACTION to verify Eviction=Disabled (noeviction) in Upstash Console.',
    );
  } else if (maxmemoryPolicy && maxmemoryPolicy !== 'noeviction') {
    issues.push(
      `maxmemory-policy is '${maxmemoryPolicy}' but BullMQ requires 'noeviction' to prevent silent job/lock loss.`,
    );
  } else if (!maxmemoryPolicy) {
    warnings.push('maxmemory-policy not reported; verify Eviction=Disabled in provider console.');
  }

  if (role === 'auth' && !singlePrimaryOk) {
    issues.push(`Auth Redis failed single-primary multi-key EVAL probe: ${topologyError || 'CROSSSLOT/error'}`);
  }

  return {
    role,
    resourceId: resourceId || null,
    hostHash,
    maxmemoryPolicy: maxmemoryPolicy || (configRestricted ? 'restricted' : 'unknown'),
    usedMemoryHuman: infoMap['used_memory_human'] || 'unknown',
    maxmemoryHuman: infoMap['maxmemory_human'] || 'unknown',
    redisVersion: infoMap['redis_version'] || 'unknown',
    singlePrimaryOk,
    ok: issues.length === 0,
    issues,
    warnings,
  };
}

function hashHost(urlStr) {
  try {
    const parsed = new URL(urlStr);
    return createHash('sha256').update(parsed.hostname.toLowerCase()).digest('hex').slice(0, 8);
  } catch {
    return 'invalid0';
  }
}

async function inspectRole(IORedis, role, urlStr, resourceId) {
  const hostHash = hashHost(urlStr);
  const isTls = urlStr.startsWith('rediss://');
  const client = new IORedis(urlStr, {
    enableOfflineQueue: false,
    commandTimeout: 3000,
    maxRetriesPerRequest: 1,
    lazyConnect: true,
    tls: isTls ? {} : undefined,
  });

  try {
    await client.connect();
    await client.ping();
    const infoRaw = await client.info();
    const infoMap = parseRedisInfo(infoRaw);

    let maxmemoryPolicy = infoMap['maxmemory_policy'] || null;
    let configRestricted = false;
    try {
      const cfg = await client.config('GET', 'maxmemory-policy');
      if (Array.isArray(cfg) && cfg.length >= 2) {
        maxmemoryPolicy = String(cfg[1]);
      }
    } catch {
      configRestricted = !maxmemoryPolicy;
    }

    let singlePrimaryOk = true;
    let topologyError = null;
    try {
      await client.eval(
        "return redis.call('EXISTS', KEYS[1]) + redis.call('EXISTS', KEYS[2])",
        2,
        'infra:probe:key_a',
        'infra:probe:key_b',
      );
    } catch (err) {
      singlePrimaryOk = false;
      topologyError = err instanceof Error ? err.message : String(err);
    }

    return evaluateRedisProviderReport({
      role,
      hostHash,
      resourceId,
      maxmemoryPolicy,
      configRestricted,
      infoMap,
      singlePrimaryOk,
      topologyError,
    });
  } finally {
    await client.quit().catch(() => client.disconnect());
  }
}

async function main() {
  const { default: IORedis } = await import('ioredis');
  const targets = [
    {
      role: 'bullmq',
      url: process.env.REDIS_URL_BULLMQ || process.env.REDIS_URL,
      resourceId: process.env.REDIS_RESOURCE_ID_BULLMQ,
    },
    {
      role: 'auth',
      url: process.env.REDIS_URL_AUTH || process.env.REDIS_URL,
      resourceId: process.env.REDIS_RESOURCE_ID_AUTH,
    },
  ].filter((t) => Boolean(t.url));

  if (targets.length === 0) {
    console.error('No REDIS_URL_BULLMQ, REDIS_URL_AUTH, or REDIS_URL provided.');
    process.exit(1);
  }

  let allOk = true;
  for (const target of targets) {
    const report = await inspectRole(IORedis, target.role, target.url, target.resourceId);
    console.log(JSON.stringify(report, null, 2));
    if (!report.ok) allOk = false;
  }

  if (!allOk) {
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error('Redis provider verification failed:', err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
