export type EmployerJobStatus = 'active' | 'expired' | 'closed';

/**
 * Derive an employer-facing job status from isActive and expiryDate.
 * Closed always wins; active jobs whose expiry timestamp has passed are 'expired'.
 */
export function deriveEmployerJobStatus(
  isActive: boolean | undefined,
  expiryDate?: string | null,
  now: number = Date.now(),
): EmployerJobStatus {
  if (isActive === false) return 'closed';
  if (expiryDate && expiryDate.trim().length > 0) {
    const expiryMs = Date.parse(expiryDate);
    if (Number.isFinite(expiryMs) && expiryMs <= now) {
      return 'expired';
    }
  }
  return 'active';
}
