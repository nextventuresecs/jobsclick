import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { closeEmployerJob, fetchEmployerJobs, updateEmployerJob } from '../src/components/workspaces/employer/employerApi';
import { isCompanyOnboardingComplete } from '../src/components/workspaces/employer/employerOnboarding';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { EmployerJobList } from '../src/components/workspaces/employer/EmployerJobList';
import { SAMPLE_JOBS } from '../src/data/sampleJobs';
import en from '../messages/en.json';
import hi from '../messages/hi.json';

vi.mock('../src/components/workspaces/employer/PromoteJobModal', () => ({ PromoteJobModal: () => null }));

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

  it('updates and closes the selected vacancy through the owner API, and propagates a denied close', async () => {
    const send = vi.fn()
      .mockResolvedValueOnce(Response.json({ title: 'Revised vacancy', description: 'A revised description' }))
      .mockResolvedValueOnce(Response.json({ success: true }))
      .mockResolvedValueOnce(Response.json({ code: 'FORBIDDEN' }, { status: 403 }));
    global.fetch = send;
    const id = '11b975a8-3cc7-405f-b03e-f5785462125d';
    const details = { title: 'Revised vacancy', description: 'A revised description' };
    await expect(updateEmployerJob(id, details)).resolves.toMatchObject(details);
    await expect(closeEmployerJob(id)).resolves.toBeUndefined();
    await expect(closeEmployerJob(id)).rejects.toThrow('FORBIDDEN');
    expect(send).toHaveBeenNthCalledWith(1, `/api/bff/jobs/${id}`, expect.objectContaining({ method: 'PUT', body: JSON.stringify(details) }));
    expect(send).toHaveBeenNthCalledWith(2, `/api/bff/jobs/${id}`, expect.objectContaining({ method: 'DELETE' }));
  });

  it.each([['en', en], ['hi', hi]] as const)('renders the %s job actions only for a manageable vacancy', (locale, messages) => {
    const job = { ...SAMPLE_JOBS[0]!, id: '11b975a8-3cc7-405f-b03e-f5785462125d' };
    const render = (status: 'active' | 'closed') => renderToStaticMarkup(createElement(
      NextIntlClientProvider, { locale, messages, timeZone: 'UTC', children: createElement(EmployerJobList, {
        jobs: [{ ...job, status }], onPostNewJob: vi.fn(), onReviewApplicants: vi.fn(), onJobChange: vi.fn(),
      }) },
    ));
    expect(render('active')).toContain(messages.EmployerWorkspace.editVacancy);
    expect(render('active')).toContain(messages.EmployerWorkspace.closeVacancy);
    expect(render('closed')).not.toContain(messages.EmployerWorkspace.closeVacancy);
  });
});
