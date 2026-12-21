import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fetchSeekerProfile } from '../src/components/workspaces/seeker/seekerApi';

describe('#182 Seeker Sponsorship UI & Quick-Add Wiring', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
    global.fetch = originalFetch;
  });

  describe('seekerApi sponsorship mapping', () => {
    it('maps active sponsorship metadata returned from /api/bff/profiles/seeker/me', async () => {
      global.fetch = vi.fn(async () =>
        new Response(
          JSON.stringify({
            id: '44444444-4444-4444-8444-444444444444',
            fullName: 'Rahul Verma',
            seekerType: 'student',
            city: 'Indore',
            skills: ['CNC'],
            preferredCategories: ['manufacturing'],
            dpdpConsentGiven: true,
            completenessScore: 90,
            enrolledViaInstitution: 'Gov ITI Indore',
            isSponsored: true,
            sponsorshipId: '55555555-5555-4555-8555-555555555555',
            sponsorshipExpiresAt: '2027-06-30T00:00:00.000Z',
            sponsoredByInstitution: 'Gov ITI Indore',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ) as typeof fetch;

      const mapped = await fetchSeekerProfile('', '', 'user-1');

      expect(mapped).not.toBeNull();
      expect(mapped?.isSponsored).toBe(true);
      expect(mapped?.sponsorshipId).toBe('55555555-5555-4555-8555-555555555555');
      expect(mapped?.sponsorshipExpiresAt).toBe('2027-06-30T00:00:00.000Z');
      expect(mapped?.sponsoredByInstitution).toBe('Gov ITI Indore');
      expect(mapped?.enrolledViaInstitution).toBe('Gov ITI Indore');
    });
  });

  describe('UI Sponsorship Visibility & Quick-Add Persistence Wiring', () => {
    it('surfaces sponsored status badge in SeekerHeader.tsx', () => {
      const source = readFileSync(
        resolve(__dirname, '../src/components/workspaces/seeker/SeekerHeader.tsx'),
        'utf-8',
      );
      expect(source).toContain('isSponsored');
      expect(source).toContain("t('sponsoredBadge')");
    });

    it('surfaces active sponsorship card and 0-credit indicator in SeekerOverviewTab.tsx', () => {
      const overviewSource = readFileSync(
        resolve(__dirname, '../src/components/workspaces/seeker/SeekerOverviewTab.tsx'),
        'utf-8',
      );
      const workspaceSource = readFileSync(
        resolve(__dirname, '../src/components/workspaces/SeekerWorkspace.tsx'),
        'utf-8',
      );
      expect(overviewSource).toContain('isSponsored');
      expect(overviewSource).toContain("t('sponsoredCardTitle')");
      expect(workspaceSource).toContain('isSponsored={profile.isSponsored}');
    });

    it('surfaces 0-credit sponsorship cost summary in JobApplyButton.tsx', () => {
      const source = readFileSync(
        resolve(__dirname, '../src/components/jobs/JobApplyButton.tsx'),
        'utf-8',
      );
      expect(source).toContain('/api/bff/profiles/seeker/me');
      expect(source).toContain('isSponsored');
      expect(source).toContain('apply-cost-summary');
    });

    it('wires QuickAddStudentForm submission through POST /api/bff/profiles/institution/students', () => {
      const source = readFileSync(
        resolve(__dirname, '../src/components/workspaces/institution/useInstitutionWorkspace.ts'),
        'utf-8',
      );
      expect(source).toContain("method: 'POST'");
      expect(source).toContain('/api/bff/profiles/institution/students');
    });
  });

  describe('Hard Invariant #8a: English & Hindi i18n Parity for #182', () => {
    it('includes all SeekerWorkspace sponsorship keys in en.json and hi.json', async () => {
      const en = (await import('../messages/en.json')).default;
      const hi = (await import('../messages/hi.json')).default;

      const requiredKeys = [
        'sponsoredBadge',
        'sponsoredCardTitle',
        'sponsoredCardDesc',
        'sponsoredValidUntil',
        'sponsoredZeroCreditBadge',
      ] as const;

      for (const key of requiredKeys) {
        expect(en.SeekerWorkspace[key]).toBeTruthy();
        expect(hi.SeekerWorkspace[key]).toBeTruthy();
      }
      expect(Object.keys(en.SeekerWorkspace).sort()).toEqual(
        Object.keys(hi.SeekerWorkspace).sort(),
      );
    });

    it('includes JobsApply cost summary keys in en.json and hi.json', async () => {
      const en = (await import('../messages/en.json')).default;
      const hi = (await import('../messages/hi.json')).default;

      const requiredKeys = ['costSponsored', 'costStandard', 'yourInstitution'] as const;
      for (const key of requiredKeys) {
        expect(en.JobsApply?.[key]).toBeTruthy();
        expect(hi.JobsApply?.[key]).toBeTruthy();
      }
      expect(Object.keys(en.JobsApply).sort()).toEqual(Object.keys(hi.JobsApply).sort());
    });
  });
});
