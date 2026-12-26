import { workspaceSlug } from '@indian-job-portal/validation';

const endpoint = '/api/bff/workspace/saved';

export async function writeBookmark(slug: string, save: boolean) {
  const response = await fetch(endpoint + '/' + encodeURIComponent(slug), {
    method: save ? 'PUT' : 'DELETE',
    credentials: 'same-origin',
  });
  if (!response.ok) throw new Error('BOOKMARK_WRITE_FAILED');
}

export function legacyBookmarks(key: string): string[] {
  try {
    const items: unknown = JSON.parse(window.localStorage.getItem(key) || '[]');
    return Array.isArray(items)
      ? [...new Set(items.filter((item): item is string => workspaceSlug.safeParse(item).success))]
      : [];
  } catch {
    return [];
  }
}

export async function loadBookmarks(key: string, signal: AbortSignal): Promise<string[]> {
  const response = await fetch(endpoint, { signal, cache: 'no-store' });
  if (!response.ok) throw new Error('BOOKMARK_LOAD_FAILED');
  const jobs = new Set(workspaceSlug.array().parse(await response.json()));
  // Only the pre-sync key is imported. Never re-import a cached server snapshot.
  const legacy = legacyBookmarks(key);
  for (const slug of legacy) {
    if (signal.aborted) break;
    if (!jobs.has(slug)) {
      const result = await fetch(endpoint + '/' + encodeURIComponent(slug), {
        method: 'PUT',
        signal,
      });
      if (result.ok) jobs.add(slug);
      else if (result.status !== 404) throw new Error('BOOKMARK_IMPORT_FAILED');
    }
    try {
      window.localStorage.setItem(
        key,
        JSON.stringify(legacyBookmarks(key).filter((id) => id !== slug)),
      );
    } catch {
      throw new Error('BOOKMARK_IMPORT_FAILED');
    }
  }
  return [...jobs];
}
