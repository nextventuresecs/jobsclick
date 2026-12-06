import { describe, expect, it } from 'vitest';
import { VerifyOtpSchema } from '@indian-job-portal/validation';

import { buildPhoneOtpVerificationPayload, getOtpVerificationErrorMessage } from '../src/lib/otp-verification.js';

describe('Phone OTP verification contract', () => {
  it.each(['job_seeker', 'employer'] as const)(
    'builds a strict-schema-compatible %s payload',
    (role) => {
      const payload = buildPhoneOtpVerificationPayload({
        phone: '9876543210',
        code: '123456',
        role,
        consentVersion: 'v1.2-2026-10',
      });

      expect(payload).toEqual({
        phone: '9876543210',
        code: '123456',
        role,
        consentVersion: 'v1.2-2026-10',
      });
      expect(VerifyOtpSchema.safeParse(payload).success).toBe(true);
    },
  );

  it('rejects the legacy consentTimestamp field through the shared strict schema', () => {
    const payload = buildPhoneOtpVerificationPayload({
      phone: '9876543210',
      code: '123456',
      role: 'job_seeker',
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
    expect(getOtpVerificationErrorMessage(status)).toBe(message);
  });
});
