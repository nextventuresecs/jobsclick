import type { VerifyOtpInput } from '@indian-job-portal/validation';

export type PhoneOtpVerificationPayload = VerifyOtpInput;

export function buildPhoneOtpVerificationPayload(
  input: VerifyOtpInput,
): PhoneOtpVerificationPayload {
  return {
    phone: input.phone,
    code: input.code,
    role: input.role,
    consentVersion: input.consentVersion,
  };
}

export function getOtpVerificationErrorMessage(status: number): string {
  switch (status) {
    case 400:
      return 'Invalid verification request.';
    case 401:
      return 'Invalid or expired OTP.';
    case 403:
      return 'Access forbidden.';
    case 429:
      return 'Too many attempts.';
    case 503:
      return 'Authentication temporarily unavailable.';
    default:
      return 'Unable to verify the OTP.';
  }
}
