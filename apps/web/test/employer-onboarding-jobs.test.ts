import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchEmployerJobs } from '../src/components/workspaces/employer/employerApi';
import { isCompanyOnboardingComplete } from '../src/components/workspaces/employer/employerOnboarding';

describe('Issue #184: Employer onboarding gate & /jobs/employer/me', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
    global.fetch = originalFetch;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    global.fetch = originalFetch;
  });

  it('treats default/bulk-invited placeholder employer profiles as incomplete', () => {
    expect(
      isCompanyOnboardingComplete({
        name: 'Enterprise',
        sector: 'Manufacturing',
        city: '',
        district: '',
      }),
    ).toBe(false);

    expect(
      isCompanyOnboardingComplete({
        name: 'Invited Employer',
        sector: 'Manufacturing',
        city: 'Pune',
        district: 'Pune',
      }),
    ).toBe(false);

    expect(
      isCompanyOnboardingComplete({
        name: 'Aarya Precision Pvt Ltd',
        sector: 'Manufacturing',
        city: '',
        district: 'Pune',
      }),
    ).toBe(false);

    expect(
      isCompanyOnboardingComplete({
        name: 'Aarya Precision Pvt Ltd',
        sector: 'Manufacturing',
        city: 'Pune',
        district: 'Pune',
      }),
    ).toBe(true);
  });

  it('fetchEmployerJobs calls /api/bff/jobs/employer/me and normalizes array response including inactive jobs', async () => {
    const employerJobs = [
      { id: 'job-active', title: 'CNC Operator', category: 'manufacturing', isActive: true },
      { id: 'job-paused', title: 'Welder (Draft)', category: 'manufacturing', isActive: false },
    ];

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => employerJobs,
    } as unknown as Response);

    const result = await fetchEmployerJobs('http://localhost:3001', '', 'usr_emp_1', 'comp_1');

    expect(global.fetch).toHaveBeenCalledWith(
      '/api/bff/jobs/employer/me',
      expect.objectContaining({
        credentials: 'include',
        cache: 'no-store',
      }),
    );
    expect(result).toEqual({ jobs: employerJobs });
  });
});
