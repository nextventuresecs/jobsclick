/**
 * Admin/deploy-time utility to bump a cache namespace version (e.g. `loc` after seed updates).
 *
 * Usage:
 *   CACHE_ENABLED=true REDIS_URL_CACHE="..." pnpm --filter @indian-job-portal/api exec tsx ../../scripts/cache/bump-namespace.ts loc
 */
import { CacheService } from '../../apps/api/src/cache/cache.service.js';
import { CacheInvalidationService } from '../../apps/api/src/cache/cache-invalidation.service.js';

const ALLOWED_DOMAINS = new Set(['loc', 'jobs']);

async function main(): Promise<void> {
  const domain = process.argv[2]?.trim();
  if (!domain || !ALLOWED_DOMAINS.has(domain)) {
    console.error(`Usage: bump-namespace.ts <${[...ALLOWED_DOMAINS].join('|')}>`);
    process.exit(1);
  }

  process.env['CACHE_ENABLED'] = 'true';
  const cache = new CacheService();
  if (!cache.isEnabled()) {
    console.error('Cache Redis client is not active. Ensure REDIS_URL_CACHE is set.');
    process.exit(1);
  }

  const invalidation = new CacheInvalidationService(cache);
  try {
    const before = await invalidation.getNamespaceVersion(domain);
    const next = await invalidation.bumpNamespaceVersion(domain);
    console.log(`Bumped namespace "${domain}" from v${before} to v${next}`);
  } finally {
    await cache.onModuleDestroy();
  }
}

main().catch((err) => {
  console.error('Failed to bump namespace version:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
