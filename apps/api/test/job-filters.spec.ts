import { Test } from '@nestjs/testing';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { beforeAll, afterAll, describe, expect, it, vi } from 'vitest';
import { JobsController } from '../src/jobs/jobs.controller.js';
import { JobsService } from '../src/jobs/jobs.service.js';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../src/auth/guards/roles.guard.js';
import { FeatureFlagGuard } from '../src/auth/guards/feature-flag.guard.js';

describe('JOB-02 public filter validation', () => {
  let app: NestFastifyApplication;
  const getJobs = vi.fn().mockResolvedValue({ jobs: [], total: 0 });
  beforeAll(async () => {
    const module = Test.createTestingModule({
      controllers: [JobsController],
      providers: [{ provide: JobsService, useValue: { getJobs } }],
    });
    for (const guard of [JwtAuthGuard, RolesGuard, FeatureFlagGuard]) {
      module.overrideGuard(guard).useValue({ canActivate: () => true });
    }
    app = (await module.compile()).createNestApplication<NestFastifyApplication>(new FastifyAdapter(), { logger: false });
    await app.init();
  });
  afterAll(async () => { await app.close(); });

  it.each(['postedDays=2', 'experienceLevel=unknown'])('rejects %s before lookup', async query => {
    getJobs.mockClear();
    const response = await app.inject({ method: 'GET', url: '/jobs?' + query });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ code: 'INVALID_JOB_FILTERS' });
    expect(getJobs).not.toHaveBeenCalled();
  });

  it('preserves valid filters and coerces pagination', async () => {
    const response = await app.inject({ method: 'GET', url: '/jobs?postedDays=7&experienceLevel=Fresher&limit=5' });
    expect(response.statusCode).toBe(200);
    expect(getJobs).toHaveBeenCalledWith({ postedDays: '7', experienceLevel: 'Fresher', limit: 5, offset: 0 });
  });
});
