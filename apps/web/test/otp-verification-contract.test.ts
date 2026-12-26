import { describe, expect, it } from 'vitest';
import { VerifyOtpSchema } from '@indian-job-portal/validation';

import { buildPhoneOtpVerificationPayload, getOtpVerificationErrorKey } from '../src/lib/otp-verification.js';
import en from '../messages/en.json';
import hi from '../messages/hi.json';

describe('Phone OTP verification contract', () => {
  it('builds a strict-schema-compatible payload without account role', () => {
    const payload = buildPhoneOtpVerificationPayload({
      phone: '9876543210',
      code: '123456',
      consentVersion: 'v1.2-2026-10',
    });

    expect(Object.keys(payload)).toEqual(['phone', 'code', 'consentVersion']);
    expect(VerifyOtpSchema.safeParse(payload).success).toBe(true);
  });

  it('rejects the legacy consentTimestamp field through the shared strict schema', () => {
    const payload = buildPhoneOtpVerificationPayload({
      phone: '9876543210',
      code: '123456',
      consentVersion: 'v1.2-2026-10',
    });

    expect(VerifyOtpSchema.safeParse({
      ...payload,
      consentTimestamp: '2026-11-30T12:00:00.000Z',
    }).success).toBe(false);
  });

  it.each([
    [400, 'Invalid verification request.'],
    [401, 'Invalid or expired OTP.'],
    [403, 'Access forbidden.'],
    [429, 'Too many attempts.'],
    [503, 'Authentication temporarily unavailable.'],
  ] as const)('maps HTTP %i to the correct verification feedback', (status, message) => {
    const key = getOtpVerificationErrorKey(status);
    expect(en.Auth[key]).toBe(message);
    expect(hi.Auth[key]).toMatch(/\p{Script=Devanagari}/u);
  });
});
