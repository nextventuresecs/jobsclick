import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '../src/app.module.js';
import { OtpGenerator } from '../src/auth/otp-generator.service.js';
import { UserRepository } from '../src/database/repositories/user.repository.js';
import { OtpRedisService } from '../src/auth/otp-redis.service.js';
import { PersistentDatabaseStore } from '../src/database/supabase.provider.js';

class MockOtpGenerator extends OtpGenerator {
  override generate(): string {
    return '123456';
  }
}

describe('Audit P0-5 & PR #97: Role Lockdown & Indian Phone Normalization (E2E)', () => {
  let app: NestFastifyApplication;
  let userRepo: UserRepository;
  let otpRedisService: OtpRedisService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(OtpGenerator)
      .useClass(MockOtpGenerator)
      .compile();

    app = moduleFixture.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    userRepo = app.get(UserRepository);
    otpRedisService = app.get(OtpRedisService);
    PersistentDatabaseStore.getInstance().clearTable('users');
    await otpRedisService.client.del('auth:verify_ip_rate:127.0.0.1', 'auth:verify_ip_rate:::1');
  });

  beforeEach(async () => {
    await otpRedisService.client.del('auth:verify_ip_rate:127.0.0.1', 'auth:verify_ip_rate:::1');
  });

  afterAll(async () => {
    await app.close();
  });

  it.each([
    ['admin', '9876514210'],
    ['msme_admin', '9876514211'],
  ] as const)('signs in a provisioned %s using mobile OTP and the stored role', async (role, phone) => {
    await otpRedisService.resetForTest(phone);
    const user = await userRepo.create({ phone, role, status: 'active', source: 'test' });
    const withoutChallenge = await app.inject({
      method: 'POST', url: '/auth/admin/otp/send', payload: { phone },
    });
    expect(withoutChallenge.statusCode).toBe(400);

    const send = await app.inject({
      method: 'POST', url: '/auth/admin/otp/send', payload: { phone, turnstileToken: 'test-token' },
    });
    expect(send.statusCode).toBe(200);

    const result = await app.inject({
      method: 'POST', url: '/auth/admin/otp/verify', payload: { phone, code: '123456' },
    });
    expect(result.statusCode).toBe(200);
    expect(result.json()).toMatchObject({ user: { id: user.id, role }, accessToken: expect.any(String) });
  });

  it('does not dispatch or sign in through the admin flow for ineligible accounts', async () => {
    const accounts = [
      { phone: '9876514212', role: 'employer', status: 'active' },
      { phone: '9876514213', role: 'admin', status: 'disabled' },
      { phone: '9876514214', role: 'msme_admin', status: 'invited' },
      { phone: '9876514215' },
    ] as const;
    for (const account of accounts) {
      if ('role' in account) await userRepo.create({ ...account, source: 'test' });
      const { phone } = account;
      await otpRedisService.resetForTest(phone);
      const send = await app.inject({
        method: 'POST', url: '/auth/admin/otp/send', payload: { phone, turnstileToken: 'test-token' },
      });
      expect(send.statusCode).toBe(200);
      expect(await otpRedisService.verifyOtp(phone, '123456')).toMatchObject({ status: 'EXPIRED' });

      // A code from the normal sign-in flow must not bypass the admin eligibility check.
      await otpRedisService.storeOtp(phone, '123456', 300);
      const result = await app.inject({
        method: 'POST', url: '/auth/admin/otp/verify', payload: { phone, code: '123456' },
      });
      expect(result.statusCode).toBe(401);
      expect(result.json()).not.toHaveProperty('accessToken');
      expect((await userRepo.findByPhone(phone))?.status ?? null).toBe('status' in account ? account.status : null);
    }
  });

  it('rejects a requested role on the login-only admin endpoint', async () => {
    const result = await app.inject({
      method: 'POST', url: '/auth/admin/otp/verify',
      payload: { phone: '9876514216', code: '123456', role: 'admin' },
    });
    expect(result.statusCode).toBe(400);
  });

  it('signs in an existing institution by registered email and mobile OTP', async () => {
    const phone = '9876514201';
    const email = 'placement@example.com';
    const user = await userRepo.create({ phone, email, role: 'intermediary', status: 'active', source: 'test' });
    await otpRedisService.storeOtp(phone, '123456', 300);

    const result = await app.inject({
      method: 'POST', url: '/auth/institution/otp/verify', payload: { email: ' Placement@EXAMPLE.com ', code: '123456' },
    });

    expect(result.statusCode).toBe(200);
    expect(result.json()).toMatchObject({ user: { id: user.id, role: 'intermediary' } });
  });

  it('does not issue an institution session for an employer or an unknown email', async () => {
    const phone = '9876514202';
    const email = 'employer@example.com';
    await userRepo.create({ phone, email, role: 'employer', status: 'active', source: 'test' });
    await otpRedisService.storeOtp(phone, '123456', 300);

    for (const address of [email, 'unknown@example.com']) {
      const result = await app.inject({
        method: 'POST', url: '/auth/institution/otp/verify', payload: { email: address, code: '123456' },
      });
      expect(result.statusCode).toBe(401);
      expect(result.json()).not.toHaveProperty('accessToken');
    }
  });

  describe('Table-Driven Role Whitelist Matrix for /auth/verify-otp', () => {
    async function countUsersByPhone(phone: string): Promise<number> {
      const allUsers = await userRepo.findAll();
      return allUsers.filter((u) => u.phone === phone).length;
    }

    const testCases: Array<{
      role: unknown;
      expectedStatus: number;
      isAllowed: boolean;
      label: string;
    }> = [
      // Allowed Self-Signup Roles
      { role: 'job_seeker', expectedStatus: 200, isAllowed: true, label: 'valid job_seeker role' },
      { role: 'employer', expectedStatus: 200, isAllowed: true, label: 'valid employer role' },

      // Forbidden Backend Elevated Roles
      { role: 'intermediary', expectedStatus: 400, isAllowed: false, label: 'elevated intermediary role' },
      { role: 'admin', expectedStatus: 400, isAllowed: false, label: 'elevated admin role' },
      { role: 'msme_admin', expectedStatus: 400, isAllowed: false, label: 'elevated msme_admin role' },

      // Forbidden Client Roles
      { role: 'jobseeker', expectedStatus: 400, isAllowed: false, label: 'client role jobseeker' },
      { role: 'institution', expectedStatus: 400, isAllowed: false, label: 'client role institution' },
      { role: 'msme_dept', expectedStatus: 400, isAllowed: false, label: 'client role msme_dept' },
      { role: 'platform_admin', expectedStatus: 400, isAllowed: false, label: 'client role platform_admin' },
      { role: 'institution_admin', expectedStatus: 400, isAllowed: false, label: 'legacy institution_admin role' },

      // Forbidden Arbitrary & Casing Variants
      { role: '', expectedStatus: 400, isAllowed: false, label: 'empty string' },
      { role: null, expectedStatus: 400, isAllowed: false, label: 'null value' },
      { role: 'ADMIN', expectedStatus: 400, isAllowed: false, label: 'uppercase ADMIN' },
      { role: 'superadmin', expectedStatus: 400, isAllowed: false, label: 'arbitrary role string' },
    ];

    let phoneCounter = Number('981' + Math.floor(1000000 + Math.random() * 8000000));

    for (const tc of testCases) {
      it(`enforces role gate for "${tc.label}" (role: ${JSON.stringify(tc.role)}) -> HTTP ${tc.expectedStatus}`, async () => {
        const testPhone = `${phoneCounter++}`;
        await otpRedisService.resetForTest(testPhone);

        // Pre-dispatch OTP so valid attempts have an active OTP record
        if (tc.isAllowed) {
          const sendRes = await app.inject({
            method: 'POST',
            url: '/auth/send-otp',
            payload: { phone: testPhone, turnstileToken: 'test-token' },
          });
          expect([200, 201]).toContain(sendRes.statusCode);
        }

        const verifyRes = await app.inject({
          method: 'POST',
          url: '/auth/verify-otp',
          payload: {
            phone: testPhone,
            code: '123456',
            role: tc.role,
          },
        });

        expect(verifyRes.statusCode).toBe(tc.expectedStatus);

        const storedUser = await userRepo.findByPhone(testPhone);

        if (tc.isAllowed) {
          expect(storedUser).toBeDefined();
          expect(storedUser).not.toBeNull();
          expect(storedUser?.role).toBe(tc.role);
          expect(await countUsersByPhone(testPhone)).toBe(1);
        } else {
          // Hard Invariant: No user record created for rejected roles
          expect(storedUser).toBeNull();
          expect(await countUsersByPhone(testPhone)).toBe(0);
        }
      });
    }

    it('asserts valid employer self-signup explicitly creates user with persisted role === "employer"', async () => {
      const employerPhone = '981' + Math.floor(1000000 + Math.random() * 8000000);
      await otpRedisService.resetForTest(employerPhone);

      const sendRes = await app.inject({
        method: 'POST',
        url: '/auth/send-otp',
        payload: { phone: employerPhone, turnstileToken: 'test-token' },
      });
      expect([200, 201]).toContain(sendRes.statusCode);

      const verifyRes = await app.inject({
        method: 'POST',
        url: '/auth/verify-otp',
        payload: {
          phone: employerPhone,
          code: '123456',
          role: 'employer',
        },
      });
      expect([200, 201]).toContain(verifyRes.statusCode);

      const storedUser = await userRepo.findByPhone(employerPhone);
      expect(storedUser).toBeDefined();
      expect(storedUser).not.toBeNull();
      expect(storedUser?.role).toBe('employer');
      expect(await countUsersByPhone(employerPhone)).toBe(1);
    });

    it('asserts omitted role in verify-otp payload defaults cleanly to "job_seeker"', async () => {
      const defaultPhone = '981' + Math.floor(1000000 + Math.random() * 8000000);
      await otpRedisService.resetForTest(defaultPhone);

      const sendRes = await app.inject({
        method: 'POST',
        url: '/auth/send-otp',
        payload: { phone: defaultPhone, turnstileToken: 'test-token' },
      });
      expect([200, 201]).toContain(sendRes.statusCode);

      // Verify payload without 'role' field
      const verifyRes = await app.inject({
        method: 'POST',
        url: '/auth/verify-otp',
        payload: {
          phone: defaultPhone,
          code: '123456',
        },
      });
      expect([200, 201]).toContain(verifyRes.statusCode);

      const storedUser = await userRepo.findByPhone(defaultPhone);
      expect(storedUser).toBeDefined();
      expect(storedUser).not.toBeNull();
      expect(storedUser?.role).toBe('job_seeker');
      expect(await countUsersByPhone(defaultPhone)).toBe(1);
    });
  });

  describe('Existing User Role Preservation', () => {
    it('preserves stored role when existing job_seeker logs in with role: "employer"', async () => {
      const phone = '9822200001';
      await otpRedisService.resetForTest(phone);

      // 1. Seed existing user with role job_seeker
      await userRepo.create({
        phone,
        role: 'job_seeker',
        status: 'active',
        source: 'seed',
      });

      // 2. Dispatch OTP
      await app.inject({
        method: 'POST',
        url: '/auth/send-otp',
        payload: { phone, turnstileToken: 'test-token' },
      });

      // 3. User attempts to submit role: 'employer'
      const verifyRes = await app.inject({
        method: 'POST',
        url: '/auth/verify-otp',
        payload: {
          phone,
          code: '123456',
          role: 'employer',
        },
      });

      expect([200, 201]).toContain(verifyRes.statusCode);
      const data = verifyRes.json();
      expect(data.user.role).toBe('job_seeker'); // Must preserve database role

      // 4. Check persistent record in database
      const userInDb = await userRepo.findByPhone(phone);
      expect(userInDb?.role).toBe('job_seeker');
    });
  });

  describe('IndianPhoneSchema Normalization & Cooldown Rate-Limit Mapping (Uses ioredis-mock)', () => {
    it('maps "+91 98765-49210" and "919876549210" to same rate limit cooldown key in ioredis-mock and blocks second request with COOLDOWN (429)', async () => {
      // NOTE: This test runs against the in-memory ioredis-mock client active during test runs.
      const canonicalPhone = '9876549210';
      const formatA = '+91 98765-49210';
      const formatB = '919876549210';

      await otpRedisService.resetForTest(canonicalPhone);

      // 1. Send OTP using format A
      const sendResA = await app.inject({
        method: 'POST',
        url: '/auth/send-otp',
        payload: { phone: formatA, turnstileToken: 'test-token' },
      });
      expect([200, 201]).toContain(sendResA.statusCode);

      // Assert that ioredis-mock stored the cooldown under the canonical phone key
      const expectedCooldownKey = `auth:cooldown:${canonicalPhone}`;
      const cooldownVal = await otpRedisService.client.get(expectedCooldownKey);
      expect(cooldownVal).toBe('1');

      // Assert that unnormalized keys were NEVER created in Redis
      expect(await otpRedisService.client.get(`auth:cooldown:${formatA}`)).toBeNull();
      expect(await otpRedisService.client.get(`auth:cooldown:${formatB}`)).toBeNull();

      // 2. Immediate second request using format B must be blocked by the 60s cool-down (returns HTTP 400 Bad Request)
      const sendResB = await app.inject({
        method: 'POST',
        url: '/auth/send-otp',
        payload: { phone: formatB, turnstileToken: 'test-token' },
      });
      expect(sendResB.statusCode).toBe(429);
      expect(sendResB.headers['retry-after']).toBeDefined();
      const bodyB = sendResB.json();
      expect(bodyB.message).toMatch(/Please wait \d+ seconds before requesting a new OTP/);

      // 3. Verify OTP using format A creates user with canonical 10-digit phone
      const verifyResA = await app.inject({
        method: 'POST',
        url: '/auth/verify-otp',
        payload: {
          phone: formatA,
          code: '123456',
        },
      });
      expect([200, 201]).toContain(verifyResA.statusCode);
      const dataA = verifyResA.json();
      expect(dataA.user.phone).toBe(canonicalPhone);

      // 4. Reset OTP in Redis and verify that format B resolves the same user record
      await otpRedisService.storeOtp(canonicalPhone, '123456', 300);
      const verifyResB = await app.inject({
        method: 'POST',
        url: '/auth/verify-otp',
        payload: {
          phone: formatB,
          code: '123456',
        },
      });
      expect([200, 201]).toContain(verifyResB.statusCode);
      const dataB = verifyResB.json();
      expect(dataB.user.id).toBe(dataA.user.id);
      expect(dataB.user.phone).toBe(canonicalPhone);
    });
  });
});
