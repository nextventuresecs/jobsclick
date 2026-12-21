import {
  VerifyEmailOtpSchema,
  VerifyLinkPhoneSchema,
  VerifyOtpSchema,
} from '@indian-job-portal/validation';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildVerifyPayload, getOtpVerifyError } from '../src/lib/otp-verify';
import { getOtpSendCooldown } from '../src/lib/otp-send';
import en from '../messages/en.json';
import hi from '../messages/hi.json';

const phone = '9876543210';
const code = '123456';
const signup = { code, role: 'job_seeker', consentVersion: 'test-version' } as const;

it('uses the server cooldown and falls back to 60 seconds for an invalid response', () => {
  expect(getOtpSendCooldown({ cooldownSeconds: 75 })).toBe(75);
  expect(getOtpSendCooldown({ cooldownSeconds: -1 })).toBe(60);
  expect(getOtpSendCooldown({ cooldownSeconds: '75' })).toBe(60);
  expect(getOtpSendCooldown(null)).toBe(60);
});

describe('OTP verify request contracts', () => {
  const cases = [
    { schema: VerifyOtpSchema, input: { ...signup, channel: 'phone', phone } },
    { schema: VerifyEmailOtpSchema, input: { ...signup, channel: 'email', email: '  TEST@example.com  ' } },
    { schema: VerifyLinkPhoneSchema, input: { channel: 'linkPhone', phone, code } },
  ] as const;

  it.each(cases)('accepts the $input.channel modal payload and rejects unknown keys', ({ schema, input }) => {
    const payload = JSON.parse(JSON.stringify(buildVerifyPayload(input)));
    expect(schema.safeParse(payload).success).toBe(true);
    expect(schema.safeParse({ ...payload, consentTimestamp: '2026-01-01T00:00:00Z' }).success).toBe(false);
  });
});

describe('OTP verify errors', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    { status: 401, body: {}, key: 'otpVerifyInvalidCode' },
    { status: 400, body: { code: 'OTP_CHALLENGE_FAILED' }, key: 'otpVerifyInvalidCode' },
    { status: 403, body: { message: 'private diagnostic' }, key: 'otpVerifyFailed' },
    { status: 409, body: {}, key: 'otpVerifyFailed' },
    { status: 429, body: {}, key: 'otpVerifyRateLimit' },
    { status: 503, body: {}, key: 'otpVerifyUnavailable' },
    { status: 500, body: {}, key: 'otpVerifyFailed' },
  ] as const)('maps HTTP $status to $key in both locales', ({ status, body, key }) => {
    expect(getOtpVerifyError(status, body)).toEqual({ key });
    expect(en.Auth[key]).toBeTruthy();
    expect(hi.Auth[key]).toBeTruthy();
  });

  it('keeps the rate-limit retry delay', () => {
    expect(getOtpVerifyError(429, { retryAfter: 12 })).toEqual({
      key: 'otpVerifyRateLimitRetry',
      seconds: 12,
    });
    expect(en.Auth.otpVerifyRateLimitRetry).toContain('{seconds,');
    expect(hi.Auth.otpVerifyRateLimitRetry).toContain('{seconds,');
  });

  it('logs counts for validation errors without including server text or request data', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(getOtpVerifyError(400, {
      formErrors: ['private diagnostic'],
      fieldErrors: { phone: [phone], code: [code] },
    })).toEqual({ key: 'otpVerifyFailed' });
    expect(warn.mock.calls).toEqual([
      ['OTP verify request validation failed', { status: 400, formErrorCount: 1, fieldErrorCount: 2 }],
    ]);
  });
});
