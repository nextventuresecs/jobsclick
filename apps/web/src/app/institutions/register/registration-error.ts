export function registrationErrorKey(
  status: number,
  code: unknown,
  sendingCode: boolean,
  staging: boolean,
) {
  if (code === 'REGISTRATION_CONTACT_IN_USE') return 'contactInUse';
  if (status === 429) return 'rateLimit';
  if (code === 'OTP_CHALLENGE_FAILED') return sendingCode ? 'securityFailed' : 'invalidCode';
  if (code === 'REGISTRATION_INVALID_INPUT') return 'invalidInput';
  if (code === 'EMAIL_OTP_DELIVERY_FAILED') return staging ? 'stagingEmailFailed' : 'emailDeliveryFailed';
  return 'requestFailed';
}
