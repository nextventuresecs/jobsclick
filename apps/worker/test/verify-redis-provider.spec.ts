import { describe, it, expect } from 'vitest';
import {
  parseRedisInfo,
  evaluateRedisProviderReport,
} from '../../../scripts/infra/verify-redis-provider.mjs';

describe('verify-redis-provider (INFRA-04)', () => {
  it('parses Redis INFO output cleanly', () => {
    const info = parseRedisInfo('# Memory\r\nused_memory_human:1.25M\r\nmaxmemory_policy:noeviction\r\n');
    expect(info['used_memory_human']).toBe('1.25M');
    expect(info['maxmemory_policy']).toBe('noeviction');
  });

  it('passes when maxmemory-policy is noeviction and single-primary probe succeeds', () => {
    const report = evaluateRedisProviderReport({
      role: 'bullmq',
      hostHash: 'abcd1234',
      resourceId: 'staging-bullmq-1',
      maxmemoryPolicy: 'noeviction',
      configRestricted: false,
      infoMap: { used_memory_human: '2M', maxmemory_human: '256M', redis_version: '7.2.0' },
      singlePrimaryOk: true,
      topologyError: null,
    });
    expect(report.ok).toBe(true);
    expect(report.issues).toEqual([]);
  });

  it('fails when eviction policy is not noeviction (e.g. allkeys-lru or volatile-lru)', () => {
    for (const badPolicy of ['allkeys-lru', 'volatile-lru']) {
      const report = evaluateRedisProviderReport({
        role: 'bullmq',
        hostHash: 'abcd1234',
        resourceId: 'staging-bullmq-1',
        maxmemoryPolicy: badPolicy,
        configRestricted: false,
        infoMap: {},
        singlePrimaryOk: true,
        topologyError: null,
      });
      expect(report.ok).toBe(false);
      expect(report.issues[0]).toContain(badPolicy);
      expect(report.issues[0]).toContain('noeviction');
    }
  });

  it('warns (REQUIRES HUMAN ACTION) when CONFIG GET is restricted on managed Redis', () => {
    const report = evaluateRedisProviderReport({
      role: 'bullmq',
      hostHash: 'abcd1234',
      resourceId: 'staging-bullmq-1',
      maxmemoryPolicy: null,
      configRestricted: true,
      infoMap: {},
      singlePrimaryOk: true,
      topologyError: null,
    });
    expect(report.ok).toBe(true);
    expect(report.warnings[0]).toContain('REQUIRES HUMAN ACTION');
  });

  it('fails when auth Redis fails single-primary multi-key EVAL probe (CROSSSLOT)', () => {
    const report = evaluateRedisProviderReport({
      role: 'auth',
      hostHash: 'efgh5678',
      resourceId: 'staging-auth-1',
      maxmemoryPolicy: 'noeviction',
      configRestricted: false,
      infoMap: {},
      singlePrimaryOk: false,
      topologyError: 'CROSSSLOT Keys in request don\'t hash to the same slot',
    });
    expect(report.ok).toBe(false);
    expect(report.issues[0]).toContain('CROSSSLOT');
  });
});
