import { toClientRole, type ClientRole } from '@indian-job-portal/validation';

export type WorkspaceKind =
  | 'seeker'
  | 'employer'
  | 'institution'
  | 'msme_admin'
  | 'admin';

const CLIENT_TO_WORKSPACE_KIND = {
  jobseeker: 'seeker',
  employer: 'employer',
  institution: 'institution',
  msme_dept: 'msme_admin',
  platform_admin: 'admin',
} as const satisfies Record<ClientRole, WorkspaceKind>;

/**
 * Resolves any backend UserRole, legacy role string, or ClientRole
 * to the canonical workspace view key.
 */
export function resolveWorkspaceKind(role: string): WorkspaceKind {
  const clientRole = toClientRole(role);
  return CLIENT_TO_WORKSPACE_KIND[clientRole];
}
