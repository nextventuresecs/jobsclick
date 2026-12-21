import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('#181 MSME Admin Bulk Employer UI & Role Gate', () => {
  describe('canAccessMsmeBulkOnboard Role Gate', () => {
    it('allows only msme_admin, msme_dept, admin, and platform_admin roles', async () => {
      const adminModule = await import('../src/components/workspaces/admin/index.js');
      expect(adminModule.canAccessMsmeBulkOnboard).toBeDefined();

      expect(adminModule.canAccessMsmeBulkOnboard('msme_admin')).toBe(true);
      expect(adminModule.canAccessMsmeBulkOnboard('msme_dept')).toBe(true);
      expect(adminModule.canAccessMsmeBulkOnboard('admin')).toBe(true);
      expect(adminModule.canAccessMsmeBulkOnboard('platform_admin')).toBe(true);

      expect(adminModule.canAccessMsmeBulkOnboard('employer')).toBe(false);
      expect(adminModule.canAccessMsmeBulkOnboard('job_seeker')).toBe(false);
      expect(adminModule.canAccessMsmeBulkOnboard('jobseeker')).toBe(false);
      expect(adminModule.canAccessMsmeBulkOnboard('intermediary')).toBe(false);
      expect(adminModule.canAccessMsmeBulkOnboard('institution')).toBe(false);
      expect(adminModule.canAccessMsmeBulkOnboard(null)).toBe(false);
      expect(adminModule.canAccessMsmeBulkOnboard(undefined)).toBe(false);
      expect(adminModule.canAccessMsmeBulkOnboard('')).toBe(false);
    });
  });

  describe('Shared BulkEmployerOnboardPanel & AdminWorkspace Tab Integration', () => {
    it('exports BulkEmployerOnboardPanel from admin workspace barrel', async () => {
      const adminModule = await import('../src/components/workspaces/admin/index.js');
      expect(adminModule.BulkEmployerOnboardPanel).toBeDefined();
      expect(typeof adminModule.BulkEmployerOnboardPanel).toBe('function');
    });

    it('wires the bulk-onboard tab inside AdminWorkspace', () => {
      const source = readFileSync(
        resolve(__dirname, '../src/components/workspaces/AdminWorkspace.tsx'),
        'utf-8',
      );
      expect(source).toContain('bulk-onboard');
      expect(source).toContain('BulkEmployerOnboardPanel');
      expect(source).toContain("t('tabBulkOnboard')");
    });

    it('gates /company/bulk-onboard with useApp session and canAccessMsmeBulkOnboard', () => {
      const source = readFileSync(
        resolve(__dirname, '../src/app/company/bulk-onboard/page.tsx'),
        'utf-8',
      );
      expect(source).toContain('useApp');
      expect(source).toContain('canAccessMsmeBulkOnboard');
      expect(source).toContain('BulkEmployerOnboardPanel');
    });
  });

  describe('Hard Invariant #8a: i18n Key Parity for #181', () => {
    it('includes tabBulkOnboard in both English and Hindi AdminWorkspace messages', async () => {
      const en = (await import('../messages/en.json')).default;
      const hi = (await import('../messages/hi.json')).default;

      expect(en.AdminWorkspace.tabBulkOnboard).toBeTruthy();
      expect(hi.AdminWorkspace.tabBulkOnboard).toBeTruthy();
      expect(Object.keys(en.AdminWorkspace).sort()).toEqual(
        Object.keys(hi.AdminWorkspace).sort(),
      );
    });

    it('includes gate & form keys with exact parity in English and Hindi BulkOnboard messages', async () => {
      const en = (await import('../messages/en.json')).default;
      const hi = (await import('../messages/hi.json')).default;

      const requiredKeys = [
        'accessDeniedTitle',
        'accessDeniedDesc',
        'signInRequiredTitle',
        'signInRequiredDesc',
        'signInButton',
        'backToWorkspace',
        'backToHome',
      ] as const;

      for (const key of requiredKeys) {
        expect(en.BulkOnboard[key]).toBeTruthy();
        expect(hi.BulkOnboard[key]).toBeTruthy();
      }

      expect(Object.keys(en.BulkOnboard).sort()).toEqual(
        Object.keys(hi.BulkOnboard).sort(),
      );
    });
  });
});
