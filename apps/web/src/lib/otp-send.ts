export function getOtpSendCooldown(body: unknown): number {
  const seconds = body && typeof body === 'object' && 'cooldownSeconds' in body
    ? body.cooldownSeconds
    : undefined;
  return typeof seconds === 'number' && Number.isSafeInteger(seconds) && seconds > 0
    ? seconds : 60;
}
