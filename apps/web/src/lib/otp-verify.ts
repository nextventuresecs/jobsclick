import type {
  VerifyEmailOtpInput,
  VerifyLinkPhoneInput,
  VerifyOtpInput,
} from '@indian-job-portal/validation';

type VerifyPayloadInput =
  | ({ channel: 'phone' } & VerifyOtpInput)
  | ({ channel: 'email' } & VerifyEmailOtpInput)
  | ({ channel: 'linkPhone' } & VerifyLinkPhoneInput);

export function buildVerifyPayload(input: VerifyPayloadInput) {
  if (input.channel === 'linkPhone') {
    return { phone: input.phone, code: input.code } satisfies VerifyLinkPhoneInput;
  }

  const { code, role, consentVersion } = input;
  if (input.channel === 'email') {
    return { email: input.email.trim().toLowerCase(), code, role, consentVersion } satisfies VerifyEmailOtpInput;
  }
  return { phone: input.phone, code, role, consentVersion } satisfies VerifyOtpInput;
}

export function getOtpVerifyError(status: number, body: unknown) {
  const details = body && typeof body === 'object' ? body as Record<string, unknown> : {};
  const { code, formErrors, fieldErrors, retryAfter } = details;

  if (status === 400 && (Array.isArray(formErrors) || (fieldErrors && typeof fieldErrors === 'object'))) {
    console.warn('OTP verify request validation failed', {
      status,
      formErrorCount: Array.isArray(formErrors) ? formErrors.length : 0,
      fieldErrorCount: fieldErrors && typeof fieldErrors === 'object' ? Object.keys(fieldErrors).length : 0,
    });
    return { key: 'otpVerifyFailed' } as const;
  }
  if (status === 429) {
    if (typeof retryAfter === 'number' && Number.isSafeInteger(retryAfter) && retryAfter > 0) {
      return { key: 'otpVerifyRateLimitRetry', seconds: retryAfter } as const;
    }
    return { key: 'otpVerifyRateLimit' } as const;
  }
  if (status === 503) return { key: 'otpVerifyUnavailable' } as const;
  if (status === 401 || code === 'OTP_CHALLENGE_FAILED') return { key: 'otpVerifyInvalidCode' } as const;
  return { key: 'otpVerifyFailed' } as const;
}
