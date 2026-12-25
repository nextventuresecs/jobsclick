import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import enMessages from '../messages/en.json';
import hiMessages from '../messages/hi.json';
import type { ApplicationData } from '../src/data/sampleWorkspaces';

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
};

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

type HookRuntime = {
  states: unknown[];
  refs: Array<{ current: unknown }>;
  effects: Array<{ deps?: readonly unknown[]; cleanup?: void | (() => void) }>;
  stateIndex: number;
  refIndex: number;
  effectIndex: number;
  pendingEffects: Array<{ idx: number; fn: () => void | (() => void) }>;
};

const runtime: HookRuntime = {
  states: [],
  refs: [],
  effects: [],
  stateIndex: 0,
  refIndex: 0,
  effectIndex: 0,
  pendingEffects: [],
};

function resetRuntime() {
  for (const eff of runtime.effects) {
    if (typeof eff.cleanup === 'function') eff.cleanup();
  }
  runtime.states = [];
  runtime.refs = [];
  runtime.effects = [];
  runtime.stateIndex = 0;
  runtime.refIndex = 0;
  runtime.effectIndex = 0;
  runtime.pendingEffects = [];
}

function depsChanged(prev?: readonly unknown[], next?: readonly unknown[]): boolean {
  if (!prev || !next) return true;
  if (prev.length !== next.length) return true;
  return next.some((v, i) => !Object.is(v, prev[i]));
}

function flushEffects() {
  const queue = runtime.pendingEffects.splice(0, runtime.pendingEffects.length);
  for (const item of queue) {
    const prev = runtime.effects[item.idx];
    if (prev && typeof prev.cleanup === 'function') prev.cleanup();
    const cleanup = item.fn();
    runtime.effects[item.idx] = { ...runtime.effects[item.idx], cleanup };
  }
}

async function flushMicrotasks(ticks = 12) {
  for (let i = 0; i < ticks; i++) {
    await Promise.resolve();
  }
  // Yield a macrotask turn so Node/undici Response.json() always settles across environments
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });
  for (let i = 0; i < ticks; i++) {
    await Promise.resolve();
  }
}

const mockUser = { id: 'user-123' };
const mockAddToast = vi.fn();

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  const useState = (initial: unknown) => {
    const idx = runtime.stateIndex++;
    if (!(idx in runtime.states)) {
      runtime.states[idx] = typeof initial === 'function' ? (initial as () => unknown)() : initial;
    }
    const setState = (next: unknown) => {
      runtime.states[idx] =
        typeof next === 'function'
          ? (next as (prev: unknown) => unknown)(runtime.states[idx])
          : next;
    };
    return [runtime.states[idx], setState];
  };
  const useRef = (initial: unknown) => {
    const idx = runtime.refIndex++;
    if (!(idx in runtime.refs)) {
      runtime.refs[idx] = { current: initial };
    }
    return runtime.refs[idx];
  };
  const useEffect = (fn: () => void | (() => void), deps?: readonly unknown[]) => {
    const idx = runtime.effectIndex++;
    const prev = runtime.effects[idx];
    if (!prev || depsChanged(prev.deps, deps)) {
      runtime.effects[idx] = { deps, cleanup: prev?.cleanup };
      runtime.pendingEffects.push({ idx, fn });
    }
  };
  const useCallback = <T extends (...args: never[]) => unknown>(fn: T, deps: readonly unknown[]) => {
    const ref = useRef({ fn, deps }) as { current: { fn: T; deps: readonly unknown[] } };
    if (depsChanged(ref.current.deps, deps)) ref.current = { fn, deps };
    return ref.current.fn;
  };
  return {
    ...actual,
    default: {
      ...actual,
      useState,
      useRef,
      useEffect,
      useCallback,
    },
    useState,
    useRef,
    useEffect,
    useCallback,
  };
});

vi.mock('next-intl', () => ({
  useTranslations: (ns: string) => (key: string) => `${ns}.${key}`,
  useLocale: () => 'en',
}));

vi.mock('next/link', () => ({
  default: ({ children, ...props }: { children: React.ReactNode; href: string }) =>
    React.createElement('a', props, children),
}));

vi.mock('../src/context/AppContext', () => ({
  useApp: () => ({ user: mockUser, addToast: mockAddToast }),
}));

import { useSeekerWorkspace } from '../src/components/workspaces/seeker/useSeekerWorkspace';
import { SeekerHomeSidebar } from '../src/components/workspaces/seeker/SeekerHomeSidebar';
import { SeekerMyJobsTab } from '../src/components/workspaces/seeker/SeekerMyJobsTab';
import type { SeekerProfileData } from '../src/data/sampleWorkspaces';

function renderHook() {
  runtime.stateIndex = 0;
  runtime.refIndex = 0;
  runtime.effectIndex = 0;
  const result = useSeekerWorkspace();
  flushEffects();
  return result;
}

function makeResponse(body: unknown, status = 200): Response {
  return new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function flattenText(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(flattenText).join(' ');
  if (React.isValidElement(node)) {
    const props = node.props as Record<string, unknown>;
    return flattenText(props['children'] as React.ReactNode);
  }
  return '';
}

function findElements(
  node: React.ReactNode,
  predicate: (el: React.ReactElement<Record<string, unknown>>) => boolean,
  found: Array<React.ReactElement<Record<string, unknown>>> = [],
): Array<React.ReactElement<Record<string, unknown>>> {
  if (!node || typeof node !== 'object') return found;
  if (Array.isArray(node)) {
    for (const child of node) findElements(child, predicate, found);
    return found;
  }
  if (React.isValidElement(node)) {
    const el = node as React.ReactElement<Record<string, unknown>>;
    if (predicate(el)) found.push(el);
    findElements(el.props['children'] as React.ReactNode, predicate, found);
  }
  return found;
}

const sampleProfile: SeekerProfileData = {
  id: 'prof-1',
  name: 'Rahul Sharma',
  phone: '',
  email: '',
  seekerType: 'individual',
  gender: 'Male',
  dob: '',
  city: 'Indore',
  district: 'Indore',
  state: 'Madhya Pradesh',
  pincode: '452001',
  qualification: 'ITI',
  institution: 'Govt ITI Indore',
  graduationYear: '2024',
  experienceYears: 1,
  skills: ['Wiring'],
  languages: ['Hindi'],
  preferredCategories: ['manufacturing'],
  preferredLocations: ['Indore'],
  willingToRelocate: false,
  completionPercentage: 80,
  bio: '',
  dpdpConsentGiven: true,
  isOnboardingComplete: true,
};

const sampleApp: ApplicationData = {
  id: 'app-1',
  jobId: 'electrician-indore',
  jobTitle: 'Maintenance Electrician',
  companyName: 'Shree Engineering',
  companyId: 'shree-eng',
  candidateId: 'cand-1',
  candidateName: 'Rahul Sharma',
  candidateEducation: '',
  candidateExperience: '',
  candidateSkills: ['Wiring'],
  appliedDate: '2026-12-01',
  status: 'interview_scheduled',
};

describe('PR #214 remaining merge blockers (behavioral TDD)', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    resetRuntime();
    vi.restoreAllMocks();
    mockAddToast.mockReset();
    global.fetch = originalFetch;
    Object.defineProperty(globalThis, 'window', {
      value: {
        localStorage: {
          getItem: vi.fn(() => null),
          setItem: vi.fn(),
        },
        print: vi.fn(),
      },
      configurable: true,
      writable: true,
    });
  });

  it('saves a profile with no optional gender without submitting an empty enum', async () => {
    let saved: unknown;
    global.fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      if (String(url).includes('/profiles/seeker/me')) {
        if (init?.method === 'PUT') {
          saved = JSON.parse(String(init.body));
          return makeResponse({ completenessScore: 70 });
        }
        return makeResponse({
          fullName: 'Test Seeker',
          city: 'Indore',
          seekerType: 'student',
          skills: ['Wiring'],
          preferredCategories: ['white'],
          dpdpConsentGiven: true,
        });
      }
      return makeResponse(String(url).includes('applications') ? [] : { jobs: [] });
    }) as typeof fetch;
    renderHook();
    await flushMicrotasks();
    renderHook().setIsEditing(true);
    renderHook().updateField('formCategories', ['manufacturing']);
    await renderHook().handleSaveProfile({ preventDefault: vi.fn() });
    expect(saved).toMatchObject({ fullName: 'Test Seeker', preferredCategories: ['manufacturing'] });
    expect(renderHook().profile.preferredCategories).toEqual(['manufacturing']);
    expect(saved).not.toHaveProperty('gender');
  });

  it('hydrates server bookmarks and rolls back failed writes', async () => {
    global.fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      if (String(url).endsWith('/workspace/saved')) return makeResponse(['remote']);
      if (init?.method === 'DELETE') return makeResponse({}, 503);
      return makeResponse({jobs: []});
    }) as typeof fetch;
    renderHook();
    await flushMicrotasks(20);
    const first=renderHook();
    expect(first.savedJobIds).toEqual(['remote']);
    first.toggleSaveJob('remote');
    expect(renderHook().savedJobIds).toEqual([]);
    await flushMicrotasks(20);
    const last=renderHook();
    expect(last.savedJobIds).toEqual(['remote']);
    expect(last.syncError).toBe(true);
  });

  it('1a. blocks entering profile editor while profile is loading or errored, and allows it once loaded or confirmed missing', async () => {
    const profileDeferred = createDeferred<Response>();
    const appsDeferred = createDeferred<Response>();

    global.fetch = vi.fn((url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('/api/bff/profiles/seeker/me')) return profileDeferred.promise;
      if (u.includes('/api/bff/jobs/applications/my')) return appsDeferred.promise;
      return Promise.resolve(makeResponse({ jobs: [] }));
    }) as typeof fetch;

    let hook = renderHook();
    expect(hook.profileStatus).toBe('loading');

    // Attempt to open editor while loading -> MUST be blocked
    hook.setIsEditing(true);
    hook = renderHook();
    expect(hook.isEditing).toBe(false);

    // Profile fetch fails -> MUST remain blocked
    profileDeferred.resolve(makeResponse({ error: 'boom' }, 500));
    await flushMicrotasks();
    hook = renderHook();
    expect(hook.profileStatus).toBe('error');
    hook.setIsEditing(true);
    hook = renderHook();
    expect(hook.isEditing).toBe(false);

    // Confirmed 404 (missing) -> MUST allow opening editor
    const missingDeferred = createDeferred<Response>();
    global.fetch = vi.fn((url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('/api/bff/profiles/seeker/me')) return missingDeferred.promise;
      return Promise.resolve(makeResponse({ jobs: [] }));
    }) as typeof fetch;

    const retryMissing = hook.retryProfile();
    missingDeferred.resolve(makeResponse(null, 404));
    await retryMissing;
    hook = renderHook();
    expect(hook.profileStatus).toBe('missing');
    hook.setIsEditing(true);
    hook = renderHook();
    expect(hook.isEditing).toBe(true);

    appsDeferred.resolve(makeResponse([]));
    await flushMicrotasks();
  });

  it('1b. ignores late superseded profile response so it cannot overwrite newer profile state or status', async () => {
    const firstProfile = createDeferred<Response>();
    const secondProfile = createDeferred<Response>();
    let callCount = 0;

    global.fetch = vi.fn((url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('/api/bff/profiles/seeker/me')) {
        callCount += 1;
        return callCount === 1 ? firstProfile.promise : secondProfile.promise;
      }
      if (u.includes('/api/bff/jobs/applications/my')) return Promise.resolve(makeResponse([]));
      return Promise.resolve(makeResponse({ jobs: [] }));
    }) as typeof fetch;

    let hook = renderHook();
    // Trigger a newer retry request before the initial request resolves
    const secondPromise = hook.retryProfile();

    // Newer request resolves first with valid profile
    secondProfile.resolve(makeResponse({ id: 'p-new', fullName: 'New Name', city: 'Pune', seekerType: 'individual' }));
    await secondPromise;
    hook = renderHook();
    expect(hook.profile.name).toBe('New Name');
    expect(hook.profileStatus).toBe('loaded');

    // Older request resolves late with 500 -> MUST be ignored
    firstProfile.resolve(makeResponse({ error: 'stale failure' }, 500));
    await flushMicrotasks();
    hook = renderHook();
    expect(hook.profile.name).toBe('New Name');
    expect(hook.profileStatus).toBe('loaded');
    expect(hook.profileError).toBe(false);
  });

  it('1c. disables desktop Home sidebar Edit/Complete profile button when profile is loading or errored and hides misleading zero counts', () => {
    const onOpenProfile = vi.fn();
    const sidebarTree = SeekerHomeSidebar({
      profile: sampleProfile,
      applicationsCount: 0,
      savedJobsCount: 2,
      interviewsCount: 0,
      isOnboardingComplete: true,
      canEditProfile: false,
      applicationsUnavailable: true,
      onOpenProfile,
      onOpenActivity: vi.fn(),
    });

    const editBtns = findElements(
      sidebarTree,
      (el) => el.type === 'button' && flattenText(el).includes('SeekerWorkspace.editProfileCta'),
    );
    expect(editBtns).toHaveLength(1);
    expect(editBtns[0]!.props['disabled']).toBe(true);
    expect(editBtns[0]!.props['aria-disabled']).toBe(true);

    const appBtn = findElements(
      sidebarTree,
      (el) => el.type === 'button' && flattenText(el).includes('SeekerWorkspace.activityApplications'),
    )[0];
    expect(appBtn).toBeDefined();
    expect(flattenText(appBtn)).toContain('—');
    expect(flattenText(appBtn)).not.toContain('0');

    const interviewBtn = findElements(
      sidebarTree,
      (el) => el.type === 'button' && flattenText(el).includes('SeekerWorkspace.activityInterviews'),
    )[0];
    expect(interviewBtn).toBeDefined();
    expect(flattenText(interviewBtn)).toContain('—');
    expect(flattenText(interviewBtn)).not.toContain('0');
  });

  it('2. slow initial profile resolution honors most recently selected Latest/Nearby filter and does NOT overwrite with For You', async () => {
    const profileDeferred = createDeferred<Response>();
    const requestedJobUrls: string[] = [];

    global.fetch = vi.fn((url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('/api/bff/profiles/seeker/me')) return profileDeferred.promise;
      if (u.includes('/api/bff/jobs/applications/my')) return Promise.resolve(makeResponse([]));
      if (u.includes('/jobs?')) {
        requestedJobUrls.push(u);
        const title = u.includes('limit=10') ? 'Latest Job Result' : 'For You Job Result';
        return Promise.resolve(
          makeResponse({
            jobs: [
              {
                slug: title.toLowerCase().replaceAll(' ', '-'),
                title,
                companyName: 'Acme Corp',
                companySlug: 'acme',
                city: 'Indore',
                category: 'manufacturing',
                minPay: 20000,
                maxPay: 25000,
                createdAt: new Date().toISOString(),
              },
            ],
          }),
        );
      }
      return Promise.resolve(makeResponse({}));
    }) as typeof fetch;

    let hook = renderHook();
    // User clicks Latest BEFORE initial profile resolves
    hook.handleSelectFeedFilter('latest');
    await flushMicrotasks();
    hook = renderHook();
    expect(hook.feedFilter).toBe('latest');
    expect(hook.recommendedJobs[0]?.title).toBe('Latest Job Result');
    expect(requestedJobUrls).toHaveLength(1);

    // Now slow initial profile finishes -> MUST NOT replace Latest with For You
    profileDeferred.resolve(
      makeResponse({
        id: 'prof-1',
        fullName: 'Rahul Sharma',
        city: 'Indore',
        seekerType: 'individual',
        preferredCategories: ['manufacturing'],
      }),
    );
    await flushMicrotasks();
    hook = renderHook();
    expect(hook.feedFilter).toBe('latest');
    expect(hook.recommendedJobs[0]?.title).toBe('Latest Job Result');
    expect(requestedJobUrls).toHaveLength(1);
  });

  it('2b. delayed Nearby selection refreshes with profile city when initial profile resolves', async () => {
    const profileDeferred = createDeferred<Response>();
    const requestedJobUrls: string[] = [];

    global.fetch = vi.fn((url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('/api/bff/profiles/seeker/me')) return profileDeferred.promise;
      if (u.includes('/api/bff/jobs/applications/my')) return Promise.resolve(makeResponse([]));
      if (u.includes('/jobs?')) {
        requestedJobUrls.push(u);
        const hasUjjain = u.includes('city=Ujjain');
        return Promise.resolve(
          makeResponse({
            jobs: [
              {
                slug: hasUjjain ? 'ujjain-fitter' : 'all-india-helper',
                title: hasUjjain ? 'Ujjain Fitter' : 'City-less Result',
                companyName: 'Acme Corp',
                companySlug: 'acme',
                city: hasUjjain ? 'Ujjain' : 'Delhi',
                category: 'manufacturing',
                minPay: 18000,
                maxPay: 22000,
                createdAt: new Date().toISOString(),
              },
            ],
          }),
        );
      }
      return Promise.resolve(makeResponse({}));
    }) as typeof fetch;

    let hook = renderHook();
    hook.handleSelectFeedFilter('nearby');
    await flushMicrotasks();
    hook = renderHook();
    expect(requestedJobUrls).toHaveLength(1);
    expect(requestedJobUrls[0]).not.toContain('city=');
    expect(hook.recommendedJobs[0]?.title).toBe('City-less Result');

    // Profile finishes with city=Ujjain -> MUST refresh Nearby with city=Ujjain
    profileDeferred.resolve(
      makeResponse({
        id: 'prof-1',
        fullName: 'Rahul Sharma',
        city: 'Ujjain',
        preferredLocations: ['Ujjain'],
        seekerType: 'individual',
        preferredCategories: ['manufacturing'],
      }),
    );
    await flushMicrotasks(12);
    hook = renderHook();
    expect(hook.feedFilter).toBe('nearby');
    expect(requestedJobUrls).toHaveLength(2);
    expect(requestedJobUrls[1]).toContain('city=Ujjain');
    expect(hook.recommendedJobs[0]?.title).toBe('Ujjain Fitter');
  });

  it('2c. selecting Nearby then Latest while profile loads keeps Latest and never overrides on resolution', async () => {
    const profileDeferred = createDeferred<Response>();
    const requestedJobUrls: string[] = [];

    global.fetch = vi.fn((url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('/api/bff/profiles/seeker/me')) return profileDeferred.promise;
      if (u.includes('/api/bff/jobs/applications/my')) return Promise.resolve(makeResponse([]));
      if (u.includes('/jobs?')) {
        requestedJobUrls.push(u);
        return Promise.resolve(
          makeResponse({
            jobs: [
              {
                slug: requestedJobUrls.length === 1 ? 'nearby-initial' : 'latest-selected',
                title: requestedJobUrls.length === 1 ? 'Nearby Initial' : 'Latest Selected',
                companyName: 'Acme Corp',
                companySlug: 'acme',
                city: 'Indore',
                category: 'manufacturing',
                minPay: 20000,
                maxPay: 25000,
                createdAt: new Date().toISOString(),
              },
            ],
          }),
        );
      }
      return Promise.resolve(makeResponse({}));
    }) as typeof fetch;

    let hook = renderHook();
    hook.handleSelectFeedFilter('nearby');
    hook.handleSelectFeedFilter('latest');
    await flushMicrotasks();
    hook = renderHook();
    expect(hook.feedFilter).toBe('latest');
    expect(hook.recommendedJobs[0]?.title).toBe('Latest Selected');
    expect(requestedJobUrls).toHaveLength(2);

    // Profile resolves -> Latest MUST NOT be reloaded or overridden
    profileDeferred.resolve(
      makeResponse({
        id: 'prof-1',
        fullName: 'Rahul Sharma',
        city: 'Ujjain',
        preferredLocations: ['Ujjain'],
        seekerType: 'individual',
      }),
    );
    await flushMicrotasks();
    hook = renderHook();
    expect(hook.feedFilter).toBe('latest');
    expect(hook.recommendedJobs[0]?.title).toBe('Latest Selected');
    expect(requestedJobUrls).toHaveLength(2);
  });

  it('2d. profile retry success refreshes active Nearby filter with loaded profile city', async () => {
    let profileCalls = 0;
    const requestedJobUrls: string[] = [];

    global.fetch = vi.fn((url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('/api/bff/profiles/seeker/me')) {
        profileCalls += 1;
        if (profileCalls === 1) return Promise.resolve(makeResponse({ error: 'down' }, 500));
        return Promise.resolve(
          makeResponse({
            id: 'prof-2',
            fullName: 'Rahul Sharma',
            city: 'Bhopal',
            preferredLocations: ['Bhopal'],
            seekerType: 'individual',
          }),
        );
      }
      if (u.includes('/api/bff/jobs/applications/my')) return Promise.resolve(makeResponse([]));
      if (u.includes('/jobs?')) {
        requestedJobUrls.push(u);
        const hasBhopal = u.includes('city=Bhopal');
        return Promise.resolve(
          makeResponse({
            jobs: [
              {
                slug: hasBhopal ? 'bhopal-tech' : 'fallback-job',
                title: hasBhopal ? 'Bhopal Technician' : 'Fallback Job',
                companyName: 'Acme Corp',
                companySlug: 'acme',
                city: hasBhopal ? 'Bhopal' : 'India',
                category: 'manufacturing',
                minPay: 19000,
                maxPay: 24000,
                createdAt: new Date().toISOString(),
              },
            ],
          }),
        );
      }
      return Promise.resolve(makeResponse({}));
    }) as typeof fetch;

    let hook = renderHook();
    await flushMicrotasks();
    hook = renderHook();
    expect(hook.profileStatus).toBe('error');

    // User switches to Nearby while profile is errored
    hook.handleSelectFeedFilter('nearby');
    await flushMicrotasks();
    hook = renderHook();
    const callsBeforeRetry = requestedJobUrls.length;
    expect(requestedJobUrls[callsBeforeRetry - 1]).not.toContain('city=');

    // Retry profile succeeds with city=Bhopal -> Nearby MUST refresh with city=Bhopal
    await hook.retryProfile();
    await flushMicrotasks();
    hook = renderHook();
    expect(hook.profileStatus).toBe('loaded');
    expect(requestedJobUrls.length).toBe(callsBeforeRetry + 1);
    expect(requestedJobUrls[requestedJobUrls.length - 1]).toContain('city=Bhopal');
    expect(hook.recommendedJobs[0]?.title).toBe('Bhopal Technician');
  });

  it('3. Interviews tab shows loading, error+retry, and hides misleading counts consistently with Applied', () => {
    const onRetryApplications = vi.fn();

    // Loading state
    const loadingTree = SeekerMyJobsTab({
      activeSubTab: 'interviews',
      onSelectSubTab: vi.fn(),
      applications: [],
      jobs: [],
      savedJobIds: [],
      onToggleSaveJob: vi.fn(),
      isLoadingApplications: true,
      applicationsError: false,
      onRetryApplications,
    });
    expect(findElements(loadingTree, (el) => el.props['role'] === 'status').length).toBeGreaterThan(0);
    expect(flattenText(loadingTree)).not.toContain('SeekerWorkspace.noInterviewsTitle');
    expect(flattenText(loadingTree)).not.toContain('SeekerWorkspace.myJobsTabInterviews (0)');
    expect(flattenText(loadingTree)).not.toContain('SeekerWorkspace.myJobsTabApplied (0)');

    // Error state + retry
    const errorTree = SeekerMyJobsTab({
      activeSubTab: 'interviews',
      onSelectSubTab: vi.fn(),
      applications: [],
      jobs: [],
      savedJobIds: [],
      onToggleSaveJob: vi.fn(),
      isLoadingApplications: false,
      applicationsError: true,
      onRetryApplications,
    });
    const alertNode = findElements(errorTree, (el) => el.props['role'] === 'alert');
    expect(alertNode).toHaveLength(1);
    expect(flattenText(errorTree)).toContain('SeekerWorkspace.appsLoadErrorTitle');
    expect(flattenText(errorTree)).not.toContain('SeekerWorkspace.noInterviewsTitle');
    expect(flattenText(errorTree)).not.toContain('SeekerWorkspace.myJobsTabInterviews (0)');

    const retryBtn = findElements(
      errorTree,
      (el) => el.type === 'button' && flattenText(el).includes('SeekerWorkspace.retry'),
    )[0];
    expect(retryBtn).toBeDefined();
    (retryBtn!.props['onClick'] as () => void)();
    expect(onRetryApplications).toHaveBeenCalledTimes(1);

    // Loaded state with interview_scheduled (no date) shows real count
    const loadedTree = SeekerMyJobsTab({
      activeSubTab: 'interviews',
      onSelectSubTab: vi.fn(),
      applications: [sampleApp],
      jobs: [],
      savedJobIds: [],
      onToggleSaveJob: vi.fn(),
      isLoadingApplications: false,
      applicationsError: false,
      onRetryApplications,
    });
    expect(flattenText(loadedTree)).toContain('SeekerWorkspace.myJobsTabInterviews (1)');
    expect(flattenText(loadedTree)).toContain('SeekerWorkspace.myJobsTabApplied (1)');
  });

  it('4. statusSelectedNotice does not direct users to unavailable Messages in English or Hindi', () => {
    expect(enMessages.SeekerWorkspace.statusSelectedNotice.toLowerCase()).not.toContain('message');
    expect(hiMessages.SeekerWorkspace.statusSelectedNotice).not.toContain('संदेश');
  });

  it('5a. unsaving a pending saved-job clears stale loading state so re-saving from Home feed resolves to loaded', async () => {
    const slowDetail = createDeferred<Response>();
    const feedDeferred = createDeferred<Response>();
    Object.defineProperty(globalThis, 'window', {
      value: {
        localStorage: {
          getItem: vi.fn(() => JSON.stringify(['slow-job'])),
          setItem: vi.fn(),
        },
        print: vi.fn(),
      },
      configurable: true,
      writable: true,
    });

    global.fetch = vi.fn((url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('/api/bff/profiles/seeker/me')) {
        return Promise.resolve(
          makeResponse({
            id: 'prof-1',
            fullName: 'Rahul Sharma',
            city: 'Indore',
            seekerType: 'individual',
          }),
        );
      }
      if (u.includes('/api/bff/jobs/applications/my')) return Promise.resolve(makeResponse([]));
      if (u.endsWith('/jobs/slow-job')) return slowDetail.promise;
      if (u.includes('/jobs?')) return feedDeferred.promise;
      return Promise.resolve(makeResponse({}));
    }) as typeof fetch;

    // 1. Seeded ["slow-job"] starts deferred GET /jobs/slow-job -> state is loading
    let hook = renderHook();
    await flushMicrotasks(4);
    hook = renderHook();
    hook = renderHook();
    expect(hook.savedJobIds).toEqual(['slow-job']);
    expect(hook.savedJobStates['slow-job']?.status).toBe('loading');

    // 2. Home feed resolves returning the same slug while detail is still pending
    feedDeferred.resolve(
      makeResponse({
        jobs: [
          {
            slug: 'slow-job',
            title: 'Home Feed Slow Job',
            companyName: 'Shree Engineering',
            companySlug: 'shree-eng',
            city: 'Indore',
            category: 'manufacturing',
            minPay: 20000,
            maxPay: 26000,
            createdAt: new Date().toISOString(),
          },
        ],
      }),
    );
    await flushMicrotasks(10);
    hook = renderHook();
    expect(hook.recommendedJobs[0]?.slug).toBe('slow-job');

    // 3. Unsave on Home while detail request is still pending
    hook.toggleSaveJob('slow-job');
    hook = renderHook();
    expect(hook.savedJobIds).toEqual([]);

    // 4. Resolve deferred detail while unsaved -> must stay removed
    slowDetail.resolve(
      makeResponse({
        slug: 'slow-job',
        title: 'Stale Detail Slow Job',
        companyName: 'Shree Engineering',
        companySlug: 'shree-eng',
        city: 'Indore',
        category: 'manufacturing',
      }),
    );
    await flushMicrotasks(10);
    hook = renderHook();
    expect(hook.savedJobIds).toEqual([]);
    expect(hook.savedJobStates['slow-job']).toBeUndefined();

    // 5. Re-save from Home feed -> must resolve to one loaded card with Home feed job
    hook.toggleSaveJob('slow-job');
    hook = renderHook();
    hook = renderHook();
    expect(hook.savedJobIds).toEqual(['slow-job']);
    expect(hook.savedJobStates['slow-job']?.status).toBe('loaded');
    if (hook.savedJobStates['slow-job']?.status === 'loaded') {
      expect(hook.savedJobStates['slow-job'].job.slug).toBe('slow-job');
      expect(hook.savedJobStates['slow-job'].job.title).toBe('Home Feed Slow Job');
    }

    const savedTree = SeekerMyJobsTab({
      activeSubTab: 'saved',
      onSelectSubTab: vi.fn(),
      applications: [],
      jobs: hook.recommendedJobs,
      savedJobIds: hook.savedJobIds,
      savedJobStates: hook.savedJobStates,
      onToggleSaveJob: hook.toggleSaveJob,
      onRetrySavedJob: hook.retrySavedJob,
      isLoadingApplications: false,
      applicationsError: false,
      onRetryApplications: vi.fn(),
    });
    const loadedCards = findElements(
      savedTree,
      (el) =>
        typeof el.props['job'] === 'object' &&
        el.props['job'] !== null &&
        (el.props['job'] as { slug?: string }).slug === 'slow-job',
    );
    expect(loadedCards).toHaveLength(1);
    expect((loadedCards[0]!.props['job'] as { title?: string }).title).toBe('Home Feed Slow Job');
  });

  it('5b. re-saving before a stale detail response arrives ignores the late response', async () => {
    const slowDetail = createDeferred<Response>();
    const feedDeferred = createDeferred<Response>();
    Object.defineProperty(globalThis, 'window', {
      value: {
        localStorage: {
          getItem: vi.fn(() => JSON.stringify(['slow-job'])),
          setItem: vi.fn(),
        },
        print: vi.fn(),
      },
      configurable: true,
      writable: true,
    });

    global.fetch = vi.fn((url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('/api/bff/profiles/seeker/me')) {
        return Promise.resolve(
          makeResponse({
            id: 'prof-1',
            fullName: 'Rahul Sharma',
            city: 'Indore',
            seekerType: 'individual',
          }),
        );
      }
      if (u.includes('/api/bff/jobs/applications/my')) return Promise.resolve(makeResponse([]));
      if (u.endsWith('/jobs/slow-job')) return slowDetail.promise;
      if (u.includes('/jobs?')) return feedDeferred.promise;
      return Promise.resolve(makeResponse({}));
    }) as typeof fetch;

    // 1. Seeded ["slow-job"] starts deferred GET /jobs/slow-job -> state is loading
    let hook = renderHook();
    await flushMicrotasks(4);
    hook = renderHook();
    hook = renderHook();
    expect(hook.savedJobIds).toEqual(['slow-job']);
    expect(hook.savedJobStates['slow-job']?.status).toBe('loading');

    // 2. Home feed resolves returning same slug with fresh title while detail is still pending
    feedDeferred.resolve(
      makeResponse({
        jobs: [
          {
            slug: 'slow-job',
            title: 'Fresh Home Feed Job',
            companyName: 'Shree Engineering',
            companySlug: 'shree-eng',
            city: 'Indore',
            category: 'manufacturing',
            minPay: 21000,
            maxPay: 28000,
            createdAt: new Date().toISOString(),
          },
        ],
      }),
    );
    await flushMicrotasks(10);
    hook = renderHook();
    expect(hook.recommendedJobs[0]?.title).toBe('Fresh Home Feed Job');

    // 3. Unsave while detail request is pending, then immediately re-save before it resolves
    hook.toggleSaveJob('slow-job');
    hook = renderHook();
    hook.toggleSaveJob('slow-job');
    hook = renderHook();
    hook = renderHook();

    expect(hook.savedJobIds).toEqual(['slow-job']);
    expect(hook.savedJobStates['slow-job']?.status).toBe('loaded');

    // 4. Stale detail response arrives late with 404 -> MUST NOT overwrite the newer saved job
    slowDetail.resolve(makeResponse(null, 404));
    await flushMicrotasks(10);
    hook = renderHook();
    expect(hook.savedJobIds).toEqual(['slow-job']);
    expect(hook.savedJobStates['slow-job']?.status).toBe('loaded');
    if (hook.savedJobStates['slow-job']?.status === 'loaded') {
      expect(hook.savedJobStates['slow-job'].job.title).toBe('Fresh Home Feed Job');
    }
  });
});
