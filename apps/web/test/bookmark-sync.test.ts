import { afterEach, expect, it, vi } from 'vitest';
import { loadBookmarks } from '../src/components/workspaces/seeker/bookmarkSync';

afterEach(() => {
  vi.unstubAllGlobals();
});

it('imports only this account’s legacy saved jobs and retries only unfinished writes', async () => {
  const storage = new Map([
    ['alice', JSON.stringify(['same', 'older', 'older', '../bad', 'expired', 'pending'])],
    ['bob', JSON.stringify(['private'])],
  ]);
  vi.stubGlobal('window', {
    localStorage: { getItem: storage.get.bind(storage), setItem: storage.set.bind(storage) },
  });
  const request = vi
    .fn()
    .mockResolvedValueOnce(Response.json(['same']))
    .mockResolvedValueOnce(new Response())
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json(['same', 'older']))
    .mockResolvedValueOnce(new Response())
    .mockResolvedValueOnce(Response.json(['same']));
  vi.stubGlobal('fetch', request);
  const load = () => loadBookmarks('alice', new AbortController().signal);
  await expect(load()).rejects.toThrow('BOOKMARK_IMPORT_FAILED');
  expect(storage.get('alice')).toBe('["pending"]');
  await expect(load()).resolves.toEqual(['same', 'older', 'pending']);
  await expect(load()).resolves.toEqual(['same']);
  expect(storage.get('bob')).toBe('["private"]');
  expect(
    request.mock.calls
      .filter(([, init]) => init.method === 'PUT')
      .map(([url]) => url.split('/').pop()),
  ).toEqual(['older', 'expired', 'pending', 'pending']);
});
