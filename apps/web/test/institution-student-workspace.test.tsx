import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf-8');

describe('PR 2: Sponsored-Student Workspace web wiring & i18n', () => {
  it('allowlists exact UUID-scoped BFF endpoints for sponsored-student workspace', () => {
    const bff = read('apps/web/src/app/api/bff/[...path]/route.ts');
    expect(bff).toContain('profiles\\/institution\\/students\\/[0-9a-f-]{36}\\/(applications|resume)');
    expect(bff).toContain('profiles\\/institution\\/students\\/[0-9a-f-]{36}\\/messages');
    expect(bff).toContain('profiles\\/seeker\\/me\\/institution-messages');
  });

  it('wires InstitutionMessages and StudentResume via BFF with no-store cache policy', () => {
    const msgs = read('apps/web/src/components/workspaces/InstitutionMessages.tsx');
    const resume = read('apps/web/src/components/workspaces/institution/StudentResume.tsx');
    const table = read('apps/web/src/components/workspaces/institution/StudentDirectoryTable.tsx');
    const seeker = read('apps/web/src/components/workspaces/SeekerWorkspace.tsx');

    expect(msgs).toContain('/api/bff/profiles/institution/students/');
    expect(msgs).toContain('/api/bff/profiles/seeker/me/institution-messages');
    expect(msgs).toContain("cache: 'no-store'");
    expect(msgs).toContain('INSTITUTION_MESSAGE_CONTACT_NOT_ALLOWED');
    expect(resume).toContain("cache: 'no-store'");
    expect(table).toContain('StudentApplications');
    expect(table).toContain('StudentResume');
    expect(table).toContain('InstitutionMessages');
    expect(seeker).toContain('profile.isSponsored');
    expect(seeker).toContain('<InstitutionMessages />');
  });

  it('maintains 100% EN/HI key parity for InstitutionStudentActivity & InstitutionStudentWorkspace', () => {
    const en = JSON.parse(read('apps/web/messages/en.json')) as Record<string, Record<string, string>>;
    const hi = JSON.parse(read('apps/web/messages/hi.json')) as Record<string, Record<string, string>>;

    for (const ns of ['InstitutionStudentActivity', 'InstitutionStudentWorkspace']) {
      expect(Object.keys(hi[ns] ?? {}).sort()).toEqual(Object.keys(en[ns] ?? {}).sort());
      expect(Object.keys(en[ns] ?? {}).length).toBeGreaterThan(0);
    }
  });
});
