import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { PersistentDatabaseStore } from '../src/database/supabase.provider.js';
import { AuditLogRepository } from '../src/database/repositories/audit-log.repository.js';
import { UserRepository } from '../src/database/repositories/user.repository.js';
import { AppModule } from '../src/app.module.js';
import { ThrottlerGuard } from '@nestjs/throttler';
import { OtpRedisService } from '../src/auth/otp-redis.service.js';
import { OtpGenerator } from '../src/auth/otp-generator.service.js';

class MockOtpGenerator extends OtpGenerator {
  override generate(): string {
    return '123456';
  }
}

describe('AuthController (e2e) - Issues #6, #7, #8', () => {
  let app: NestFastifyApplication;
  let authToken = '';
  const testPhone = '987' + Math.floor(1000000 + Math.random() * 9000000);

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideGuard(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .overrideProvider(OtpGenerator)
      .useClass(MockOtpGenerator)
      .compile();

    app = moduleFixture.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );

    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('POST /auth/send-otp - sends OTP successfully and enforces cool-down', async () => {
    await app.get(OtpRedisService).resetForTest(testPhone);

    const res1 = await app.inject({
      method: 'POST',
      url: '/auth/send-otp',
      payload: { phone: testPhone, turnstileToken: 'test-token' },
    });

    expect([200, 201]).toContain(res1.statusCode);
    const body1 = JSON.parse(res1.payload);
    expect(body1.success).toBe(true);
    expect(body1.cooldownSeconds).toBe(60);

    // Immediate second request should be blocked by cool-down (HTTP 429 per AUTH-03)
    const res2 = await app.inject({
      method: 'POST',
      url: '/auth/send-otp',
      payload: { phone: testPhone, turnstileToken: 'test-token' },
    });

    expect(res2.statusCode).toBe(429);
    const body2 = JSON.parse(res2.payload);
    expect(body2.message).toContain('Please wait');
  });

  it('POST /auth/verify-otp - registers a job seeker by verified phone', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/verify-otp',
      payload: { phone: testPhone, code: '123456' },
    });

    expect([200, 201]).toContain(res.statusCode);
    const body = JSON.parse(res.payload);
    expect(body.accessToken).toBeDefined();
    expect(body.user.phone).toBe(testPhone);
    expect(body.user.role).toBe('job_seeker');
    authToken = body.accessToken;
  });

  it('POST /auth/email/add & /auth/email/verify - handles secondary email verification', async () => {
    const resAdd = await app.inject({
      method: 'POST',
      url: '/auth/email/add',
      headers: { authorization: `Bearer ${authToken}` },
      payload: { email: `employer_${testPhone}@msme.in` },
    });

    expect([200, 201]).toContain(resAdd.statusCode);
    const bodyAdd = JSON.parse(resAdd.payload);
    expect(bodyAdd.success).toBe(true);
  });

  it('POST /auth/sign-out-all - signs out of all devices', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/sign-out-all',
      headers: { authorization: `Bearer ${authToken}` },
    });

    expect([200, 201]).toContain(res.statusCode);
    const body = JSON.parse(res.payload);
    expect(body.success).toBe(true);
  });
  it('activates an invited student after the roster link is ready', async () => {
    const phone = '976' + Math.floor(1000000 + Math.random() * 9000000);
    const users = app.get(UserRepository);
    const invited = await users.create({ phone, role: 'job_seeker', status: 'invited', source: 'test_college' });
    const verify = async () => {
      await app.get(OtpRedisService).storeOtp(phone, '123456');
      return app.inject({
        method: 'POST',
        url: '/auth/verify-otp',
        payload: { phone, code: '123456' },
      });
    };

    expect((await verify()).statusCode).toBe(409);
    expect((await users.findById(invited.id))?.status).toBe('invited');
    PersistentDatabaseStore.getInstance().setRow('job_seeker_profiles', invited.id, {
      id: invited.id,
      user_id: invited.id,
      institution_id: 'test-college',
      seeker_type: 'student',
    });
    const response = await verify();
    expect(response.statusCode).toBe(200);
    expect(response.json().user).toMatchObject({ id: invited.id, status: 'active', role: 'job_seeker' });
  });

  it('appends a contact-free audit event on provisioned admin login', async () => {
    const phone = '986' + Math.floor(1000000 + Math.random() * 9000000);
    const admin = await app.get(UserRepository).create({ phone, role: 'admin', status: 'active' });
    await app.get(OtpRedisService).storeOtp(phone, '123456');
    const response = await app.inject({
      method: 'POST',
      url: '/auth/verify-otp',
      payload: { phone, code: '123456' },
    });
    expect(response.statusCode).toBe(200);
    const logs = await app.get(AuditLogRepository).findAll();
    expect(logs).toEqual(expect.arrayContaining([
      expect.objectContaining({ actor_id: admin.id, action: 'ADMIN_LOGIN', meta: {} }),
    ]));
  });

});
