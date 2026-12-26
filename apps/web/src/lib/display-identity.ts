import type { ClientRole } from '@indian-job-portal/validation';

const ROLE_AVATAR_INITIAL: Record<ClientRole, string> = {
  platform_admin: 'A',
  msme_dept: 'M',
  employer: 'E',
  institution: 'I',
  jobseeker: 'J',
};

export function getAvatarInitial(userName?: string | null, role?: ClientRole | null): string {
  const trimmed = (userName ?? '').trim();
  if (trimmed) {
    const first = Array.from(trimmed)[0];
    if (first) return first.toUpperCase();
  }
  if (role && ROLE_AVATAR_INITIAL[role]) {
    return ROLE_AVATAR_INITIAL[role];
  }
  return 'U';
}

export function extractGreetingName(fullName?: string | null): string {
  const trimmed = (fullName ?? '').trim();
  if (!trimmed) return '';
  return trimmed.replace(/\s+/g, ' ');
}
