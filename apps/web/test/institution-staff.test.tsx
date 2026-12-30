import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf-8');

describe('PR 3: Institution Staff Invites web wiring & i18n', () => {
  it('passes invite tokens via URL hash fragment (never query string) and uses BFF allowlist', () => {
    const staff = read('apps/web/src/components/workspaces/institution/InstitutionStaff.tsx');
    const accept = read('apps/web/src/app/institutions/staff/accept/page.tsx');
    const bff = read('apps/web/src/app/api/bff/[...path]/route.ts');

    expect(staff).toContain('invitation.hash =');
    expect(staff).not.toContain('invitation.search =');
    expect(accept).toContain('window.location.hash');
    expect(accept).toContain('institutionStaffInvite');
    expect(bff).toContain('auth\\/institution\\/staff-invites');
    expect(bff).toContain('auth\\/institution\\/member-rosters');
  });

  it('maintains 100% EN/HI key parity for InstitutionStaff', () => {
    const en = JSON.parse(read('apps/web/messages/en.json')) as Record<string, Record<string, string>>;
    const hi = JSON.parse(read('apps/web/messages/hi.json')) as Record<string, Record<string, string>>;
    expect(Object.keys(hi.InstitutionStaff ?? {}).sort()).toEqual(
      Object.keys(en.InstitutionStaff ?? {}).sort(),
    );
    expect(Object.keys(en.InstitutionStaff ?? {}).length).toBeGreaterThanOrEqual(15);
  });
});
