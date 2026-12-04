import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, expect, it, vi } from 'vitest';
import messages from '../messages/en.json';
import EmployerBulkOnboardPage from '../src/app/company/bulk-onboard/page';
import { uploadBulkRoster } from '../src/lib/bulk-upload';
import { previewInviteWave, queueInviteWave } from '../src/components/workspaces/institution/institutionApi';

vi.mock('../src/components/layout/Navbar', () => ({ Navbar: () => null }));
vi.mock('../src/components/layout/Footer', () => ({ Footer: () => null }));
vi.mock('../src/context/AppContext', () => ({
  useApp: () => ({
    user: { id: 'msme-admin-1', role: 'msme_admin' },
    isAuthenticated: true,
    isLoadingSession: false,
    openAuthModal: vi.fn(),
  }),
}));

afterEach(() => vi.unstubAllGlobals());

it('previews up to the available MSME recipients and submits the exact quoted wave', async () => {
  const quote = { waveSize: 2, costPerSmsInr: 0.2, totalCostInr: 0.4 };
  const send = vi.fn()
    .mockResolvedValueOnce(Response.json(quote))
    .mockResolvedValueOnce(Response.json({ status: 'dispatched' }));
  vi.stubGlobal('fetch', send);
  const preview = await previewInviteWave('batch-1', 10_000, { upTo: true });
  await queueInviteWave('batch-1', preview);
  expect(send.mock.calls[0]?.[0]).toBe('/api/bulk/invites/preview?upTo=true');
  expect(JSON.parse(send.mock.calls[1]?.[1].body)).toEqual({ batchId: 'batch-1', waveSize: 2, costPerSmsInr: 0.2 });
});

it('opens employer onboarding with an empty roster and a disabled queue button', () => {
  const html = renderToStaticMarkup(
    <NextIntlClientProvider locale="en" timeZone="UTC" messages={{ BulkOnboard: messages.BulkOnboard }}>
      <EmployerBulkOnboardPage />
    </NextIntlClientProvider>,
  );
  expect(html).toMatch(/<textarea[^>]*><\/textarea>/);
  expect(html).not.toContain('Shree Ganesh Textiles');
  expect(html).not.toContain('value="District Industries Centre');
  expect(html.match(/<button[^>]*type="submit"[^>]*>/)?.[0]).toContain('disabled');
});

it('submits the selected Excel file through the authenticated multipart route', async () => {
  const file = new File(['synthetic workbook bytes'], 'roster.xlsx');
  const send = vi.fn().mockResolvedValue(Response.json({ id: 'batch-1', source: 'District Office', totalRows: 1 }));
  vi.stubGlobal('fetch', send);
  await expect(uploadBulkRoster(' District Office ', 'employer', file)).resolves.toMatchObject({ id: 'batch-1' });
  const [url, request] = send.mock.calls[0]!;
  expect(url).toBe('/api/bulk/batches/file');
  expect(request.body.get('source')).toBe('District Office');
  expect(request.body.get('entityType')).toBe('employer');
  expect(request.body.get('file')).toBe(file);
});
