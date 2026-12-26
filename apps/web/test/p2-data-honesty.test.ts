import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('P2 data honesty & role gating (#7, #8, #9)', () => {
  it('#8 deriveEmployerJobStatus separates active, expired, and closed accurately', async () => {
    const { deriveEmployerJobStatus } = await import(
      '../src/components/workspaces/employer/employerJobStatus.js'
    );
    const now = Date.parse('2026-12-26T00:00:00.000Z');
    expect(deriveEmployerJobStatus(true, '2020-01-01T00:00:00.000Z', now)).toBe('expired');
    expect(deriveEmployerJobStatus(true, '2026-12-26T00:00:00.000Z', now)).toBe('expired');
    expect(deriveEmployerJobStatus(false, '2099-01-01T00:00:00.000Z', now)).toBe('closed');
    expect(deriveEmployerJobStatus(false, '2020-01-01T00:00:00.000Z', now)).toBe('closed');
    expect(deriveEmployerJobStatus(true, '2099-01-01T00:00:00.000Z', now)).toBe('active');
    expect(deriveEmployerJobStatus(true, '', now)).toBe('active');
    expect(deriveEmployerJobStatus(true, null, now)).toBe('active');
    expect(deriveEmployerJobStatus(true, undefined, now)).toBe('active');
  });

  it('#8 EmployerOverviewTab counts only status === "active" in Live Postings', () => {
    const src = readFileSync(
      resolve(__dirname, '../src/components/workspaces/employer/EmployerOverviewTab.tsx'),
      'utf8',
    );
    expect(src).toContain("j.status === 'active'");
    expect(src).not.toContain("j.status !== 'closed'");
  });

  it('#7 AdminWorkspace gates audit/analytics fetches and audit tab behind canViewAdminOnly', () => {
    const src = readFileSync(
      resolve(__dirname, '../src/components/workspaces/AdminWorkspace.tsx'),
      'utf8',
    );
    expect(src).toContain('canViewAdminOnly');
    expect(src).toContain("toClientRole(user!.role) === 'platform_admin'");
    expect(src).toContain("badgeMsmePending");
    expect(src).not.toContain("badgeUdyamVerified");
    expect(src).toMatch(/if\s*\(canViewAdminOnly\)\s*\{[\s\S]*?\/api\/bff\/admin\/audit-logs/);
    expect(src).toMatch(/if\s*\(canViewAdminOnly\)\s*\{[\s\S]*?\/api\/bff\/admin\/reports\/analytics/);
    expect(src).not.toContain('No audit trail events found.');
  });

  it('#9 company detail page never hardcodes Verified MSME Enterprise or Verified In-Process', () => {
    const detailSrc = readFileSync(
      resolve(__dirname, '../src/app/company/[id]/page.tsx'),
      'utf8',
    );
    expect(detailSrc).toContain('company.verified && company.isMsme');
    expect(detailSrc).not.toContain('Verified In-Process');
    expect(detailSrc).toContain("tDetail('verifiedMsmeEnterprise')");
    expect(detailSrc).toContain("tDetail('pendingVerification')");
    expect(detailSrc).toContain('isMsme: Boolean(data.isMsme)');

    const listSrc = readFileSync(resolve(__dirname, '../src/app/company/page.tsx'), 'utf8');
    expect(listSrc).not.toContain('Boolean(b.verified ?? b.isMsme)');
    expect(listSrc).toContain('verified: Boolean(b.verified)');
  });

  it('#7 AdminWorkspace omits audit tab when canViewAdminOnly is false and re-runs effect on role change', () => {
    const src = readFileSync(
      resolve(__dirname, '../src/components/workspaces/AdminWorkspace.tsx'),
      'utf8',
    );
    expect(src).toContain('canViewAdminOnly && activeTab === \'audit\'');
    expect(src).toContain('[user?.id, canViewAdminOnly, reloadSeq]');
  });
});
