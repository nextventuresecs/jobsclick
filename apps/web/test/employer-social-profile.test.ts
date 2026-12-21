import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { updateBusinessProfileApi } from '../src/components/workspaces/employer/employerApi';
import { loadEmployerWorkspaceData } from '../src/components/workspaces/employer/loadEmployerWorkspaceData';
import { useCompanyProfileState } from '../src/components/workspaces/employer/useCompanyProfileState';
import { SAMPLE_COMPANIES, type CompanyItem } from '../src/data/sampleCompanies';

const hooks = vi.hoisted(() => ({ states: [] as unknown[], index: 0 }));
vi.mock('react', () => ({
  useState<T>(initial: T) {
    const index = hooks.index++;
    if (!(index in hooks.states)) hooks.states[index] = initial;
    return [hooks.states[index], (next: T | ((previous: T) => T)) => {
      hooks.states[index] = typeof next === 'function'
        ? (next as (previous: T) => T)(hooks.states[index] as T)
        : next;
    }];
  },
}));

describe('EMP-04 employer social profile', () => {
  const saved = {
    instagram: 'https://instagram.com/saved',
    facebook: 'https://facebook.com/saved',
    youtube: 'https://youtube.com/@saved',
    other: 'https://example.com/saved',
  };
  let company: CompanyItem;

  function renderEditor() {
    hooks.index = 0;
    return useCompanyProfileState(company);
  }

  async function loadProfile(socialMedia?: CompanyItem['socialMedia']) {
    const { syncFromBusinessProfile } = renderEditor();
    vi.stubGlobal('fetch', vi.fn().mockImplementation((path: string) => Promise.resolve(
      Response.json(path === '/api/bff/profiles/business/me' ? { companyName: company.name, socialMedia } : [])
    )));
    await new Promise<void>((resolve) => {
      loadEmployerWorkspaceData({
        apiUrl: 'http://localhost:3001', authHeader: '', userId: company.id, company,
        setCompany: (next) => { company = typeof next === 'function' ? next(company) : next; },
        setIsOnboardingComplete: () => resolve(),
        syncFromBusinessProfile,
        setCompanyJobs: vi.fn(),
        setApplicants: vi.fn(),
      });
    });
  }

  beforeEach(() => {
    hooks.states = [];
    company = { ...SAMPLE_COMPANIES[0]!, socialMedia: undefined };
  });

  afterEach(() => vi.unstubAllGlobals());

  it('fills the company card and editor with saved links after a reload', async () => {
    await loadProfile(saved);
    expect(company.socialMedia).toEqual(saved);
    expect(renderEditor().formData).toMatchObject({
      formInstagram: saved.instagram,
      formFacebook: saved.facebook,
      formYoutube: saved.youtube,
      formOtherSocial: saved.other,
    });
  });

  it('preserves edits while a profile reload resolves and older responses omit links', async () => {
    const { setFormInstagram, setFormYoutube } = renderEditor().formData;
    setFormInstagram('https://instagram.com/edited');
    setFormYoutube('');
    await loadProfile(saved);
    await loadProfile();

    const updated = renderEditor().getUpdatedCompany(company);
    const send = vi.fn().mockResolvedValue(Response.json({ success: true }));
    vi.stubGlobal('fetch', send);
    await updateBusinessProfileApi('http://localhost:3001', '', company.id, updated);

    const [, request] = send.mock.calls[0]!;
    expect(JSON.parse(request.body).socialMedia).toEqual({
      ...saved,
      instagram: 'https://instagram.com/edited',
      youtube: '',
    });
  });

  it('omits social settings when an older response omits them and no link was edited', async () => {
    await loadProfile();
    expect(renderEditor().getUpdatedCompany(company).socialMedia).toBeUndefined();
  });
});
