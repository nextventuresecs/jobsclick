import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchSeekerApplications, fetchSeekerProfile } from '../src/components/workspaces/seeker/seekerApi';
import en from '../messages/en.json';
import hi from '../messages/hi.json';

afterEach(() => vi.unstubAllGlobals());

describe('JS-02 JOB-03 truthful workspace', () => {
  it.each([401,403,500])('does not replace data with an empty profile or tracker on %s', async status => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status }));
    await expect(fetchSeekerProfile('', '', 'test')).rejects.toThrow();
    await expect(fetchSeekerApplications('', '', 'test')).rejects.toThrow();
  });
  it('distinguishes missing profiles from invalid responses', async () => {
    vi.stubGlobal('fetch', async () => new Response('{"message":"Job seeker profile not found"}', { status: 404 }));
    expect(await fetchSeekerProfile('', '', 'test')).toBeNull();
    vi.stubGlobal('fetch', async () => Response.json({}));
    await expect(fetchSeekerProfile('', '', 'test')).rejects.toThrow();
    await expect(fetchSeekerApplications('', '', 'test')).rejects.toThrow();
  });
  it.each([en,hi])('keeps engineering labels out of candidate copy', messages => {
    expect(JSON.stringify(messages.SeekerWorkspace)).not.toMatch(/Hard Invariant|Verified Vector|Verified Candidate Dossier/i);
  });
});
