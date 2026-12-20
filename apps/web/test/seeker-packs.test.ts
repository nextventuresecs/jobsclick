import { afterEach, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from '../src/app/api/wallet/packs/route';
import { forwardBffRequest } from '../src/lib/bff';

vi.mock('../src/lib/bff', () => ({ forwardBffRequest: vi.fn(() => Response.json([])) }));
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

it.each([['false','false'],['true','false'],['false','true']])('WAL-03 hides checkout for flags %s / %s', async (payments, recharge) => {
  vi.stubEnv('ENABLE_P2_PAYMENTS', payments);
  vi.stubEnv('ENABLE_P2_WALLET_RECHARGE', recharge);
  expect((await GET(new NextRequest('https://example.test/api/wallet/packs'))).status).toBe(404);
  expect(forwardBffRequest).not.toHaveBeenCalled();
});

it('WAL-03 queries packs only when both flags permit checkout', async () => {
  vi.stubEnv('ENABLE_P2_PAYMENTS', 'true');
  vi.stubEnv('ENABLE_P2_WALLET_RECHARGE', 'true');
  const request = new NextRequest('https://example.test/api/wallet/packs');
  await GET(request);
  expect(forwardBffRequest).toHaveBeenCalledWith(request, '/wallet/packs');
});
