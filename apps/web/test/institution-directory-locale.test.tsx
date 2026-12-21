import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import InstitutionsDirectoryPage, { generateMetadata as directoryMetadata } from '../src/app/institutions/page';
import * as companyRoute from '../src/app/company/[id]/page';
import * as institutionRoute from '../src/app/institution/[id]/page';

const institution = {
  slug: '01abcd234xyz', institutionName: 'Fixture Technical Institute', institutionType: 'iti',
  affiliation: 'Technical Board', establishmentYear: 2001, city: 'Indore',
  district: 'Indore', state: 'Madhya Pradesh', tradesOffered: ['Welding'], annualCapacity: 120,
};

const { getLocale } = vi.hoisted(() => ({ getLocale: vi.fn<() => Promise<string>>() }));

vi.mock('next-intl/server', () => ({ getLocale, getTranslations: async () => (key: string) => key }));
vi.mock('../src/components/layout/Navbar', () => ({ Navbar: () => null }));
vi.mock('../src/components/layout/Footer', () => ({ Footer: () => null }));

describe('institution directory navigation', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([['hi', '/hi'], ['en', '']])('preserves the %s route locale', async (locale, prefix) => {
    getLocale.mockResolvedValue(locale);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json([institution])));

    const page = renderToStaticMarkup(await InstitutionsDirectoryPage({}));

    expect(page).toContain(`action="${prefix}/institutions"`);
    expect(page).toContain(`href="${prefix}/institutions?type=iti"`);
    expect(page).toContain(`href="${prefix}/institution/${institution.slug}"`);
    expect(page).toContain(`href="${prefix}/workspace?signIn=institution"`);
    expect(page).toContain(`href="${prefix}/institutions/register"`);
    expect(page).toContain(`href="${prefix}/how-it-works#institutions"`);
  });

  it.each([200, 503])('shows no demo profiles when the directory responds with %s', async (status) => {
    getLocale.mockResolvedValue('en');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json([], { status })));
    const page = renderToStaticMarkup(await InstitutionsDirectoryPage({}));
    expect(page).not.toContain('/institution/');
  });
});

describe('public profile metadata', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([['hi', '/hi'], ['en', '']])('uses the public URL and profile content in %s', async (locale, prefix) => {
    getLocale.mockResolvedValue(locale);
    vi.stubGlobal('fetch', vi.fn(async (url: string) => Response.json(
      url.includes('/business/')
        ? { slug: 'fixture-company', companyName: 'Fixture Company', description: 'Company overview' }
        : { ...institution, about: 'Institute overview' },
    )));
    const companyPath = '/company/fixture-company';
    const institutionPath = '/institution/' + institution.slug;
    for (const [route, slug, path, title, description] of [
      [companyRoute, 'fixture-company', companyPath, 'Fixture Company', 'Company overview'],
      [institutionRoute, institution.slug, institutionPath, institution.institutionName, 'Institute overview'],
    ] as const) {
      expect(await route.generateMetadata({ params: Promise.resolve({ id: slug }) })).toMatchObject({
        title,
        description,
        alternates: { canonical: prefix + path, languages: { en: path, hi: '/hi' + path, 'x-default': path } },
        openGraph: { title, description, url: prefix + path },
      });
    }
    expect(await directoryMetadata()).toMatchObject({
      alternates: { canonical: prefix + '/institutions' },
    });
  });
});
