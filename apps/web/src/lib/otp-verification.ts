import type { VerifyOtpInput } from '@indian-job-portal/validation';

export type PhoneOtpVerificationPayload = Pick<VerifyOtpInput, 'phone' | 'code' | 'consentVersion'>;

export function buildPhoneOtpVerificationPayload(
  input: PhoneOtpVerificationPayload,
): PhoneOtpVerificationPayload {
  return {
    phone: input.phone,
    code: input.code,
    consentVersion: input.consentVersion,
  };
}

export function getOtpVerificationErrorKey(status: number) {
  switch (status) {
    case 400:
      return 'verificationBadRequest';
    case 401:
      return 'verificationInvalidCode';
    case 403:
      return 'verificationForbidden';
    case 429:
      return 'verificationRateLimited';
    case 503:
      return 'verificationUnavailable';
    default:
      return 'verificationFailed';
  }
}
