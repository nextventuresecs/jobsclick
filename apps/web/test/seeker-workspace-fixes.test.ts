import React from 'react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { JobItem } from '../src/data/sampleJobs';
import type { ApplicationData, SeekerProfileData } from '../src/data/sampleWorkspaces';
import enMessages from '../messages/en.json';
import hiMessages from '../messages/hi.json';

vi.mock('next-intl', () => ({
  useTranslations: (ns: string) => (key: string) => `${ns}.${key}`,
  useLocale: () => 'en',
}));

vi.mock('next/link', () => ({
  default: ({ children, ...props }: { children: React.ReactNode; href: string }) =>
    React.createElement('a', props, children),
}));

import {
  fetchPublicJobBySlug,
  isInterviewApplication,
  rankJobsForFeed,
  scoreJobRelevance,
} from '../src/components/workspaces/seeker/seekerWorkspaceHelpers';
import { SeekerApplicationsList } from '../src/components/workspaces/seeker/SeekerApplicationsList';
import { SeekerMyJobsTab } from '../src/components/workspaces/seeker/SeekerMyJobsTab';

function makeJob(overrides: Partial<JobItem> = {}): JobItem {
  return {
    id: 'job-1',
    slug: 'electrician-indore',
    companySlug: 'shree-eng',
    title: 'Maintenance Electrician',
    companyName: 'Shree Engineering',
    companyId: 'shree-eng',
    location: 'Indore',
    district: 'Indore',
    state: 'Madhya Pradesh',
    category: 'manufacturing',
    employmentType: 'Full-time',
    salaryMin: 18000,
    salaryMax: 25000,
    openings: 2,
    experienceLevel: 'Fresher',
    skills: ['Wiring', 'Safety'],
    description: 'Maintain electrical panels.',
    requirements: [],
    postedDate: new Date().toISOString(),
    expiryDate: new Date(Date.now() + 86_400_000 * 30).toISOString(),
    isFeatured: false,
    ...overrides,
  };
}

function makeProfile(overrides: Partial<SeekerProfileData> = {}): SeekerProfileData {
  return {
    id: 'usr-1',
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
    qualification: 'ITI Electrician',
    institution: 'Govt ITI Indore',
    graduationYear: '2024',
    experienceYears: 0,
    skills: ['Wiring', 'Tally'],
    languages: ['Hindi'],
    preferredCategories: ['manufacturing'],
    preferredLocations: ['Indore'],
    willingToRelocate: false,
    completionPercentage: 80,
    bio: '',
    dpdpConsentGiven: true,
    isOnboardingComplete: true,
    ...overrides,
  };
}

function makeApp(overrides: Partial<ApplicationData> = {}): ApplicationData {
  return {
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
    status: 'applied',
    ...overrides,
  };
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

describe('Seeker workspace PR #214 fixes', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
    global.fetch = originalFetch;
  });

  describe('1. Saved jobs resolution via public slug independent of recommendations', () => {
    it('returns found job from GET /jobs/:slug', async () => {
      global.fetch = vi.fn(async (url: string | URL | Request) => {
        expect(String(url)).toBe('https://api.example.test/jobs/cnc-operator-pune');
        return new Response(
          JSON.stringify({
            slug: 'cnc-operator-pune',
            title: 'CNC Operator',
            companyName: 'Pune Auto Parts',
            companySlug: 'pune-auto',
            city: 'Pune',
            category: 'manufacturing',
            minPay: 22000,
            maxPay: 30000,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }) as typeof fetch;

      const result = await fetchPublicJobBySlug('https://api.example.test', 'cnc-operator-pune');
      expect(result.status).toBe('found');
      if (result.status === 'found') {
        expect(result.job.slug).toBe('cnc-operator-pune');
        expect(result.job.title).toBe('CNC Operator');
        expect(result.job.companyName).toBe('Pune Auto Parts');
      }
    });

    it('returns unavailable on 404 and error on 500 or network failure', async () => {
      global.fetch = vi.fn(async () => new Response(null, { status: 404 })) as typeof fetch;
      expect((await fetchPublicJobBySlug('https://api.example.test', 'gone-job')).status).toBe(
        'unavailable',
      );

      global.fetch = vi.fn(async () => new Response(null, { status: 500 })) as typeof fetch;
      expect((await fetchPublicJobBySlug('https://api.example.test', 'flaky-job')).status).toBe(
        'error',
      );

      global.fetch = vi.fn(async () => {
        throw new Error('offline');
      }) as typeof fetch;
      expect((await fetchPublicJobBySlug('https://api.example.test', 'offline-job')).status).toBe(
        'error',
      );
    });

    it('renders unavailable and error saved jobs with remove and retry controls even when not in recommendations', () => {
      const onToggleSaveJob = vi.fn();
      const onRetrySavedJob = vi.fn();
      const tree = SeekerMyJobsTab({
        activeSubTab: 'saved',
        onSelectSubTab: vi.fn(),
        applications: [],
        jobs: [], // intentionally empty recommendations
        savedJobIds: ['gone-slug', 'error-slug', 'loaded-slug'],
        savedJobStates: {
          'gone-slug': { status: 'unavailable' },
          'error-slug': { status: 'error' },
          'loaded-slug': {
            status: 'loaded',
            job: makeJob({ slug: 'loaded-slug', title: 'Saved Outside Feed' }),
          },
        },
        onToggleSaveJob,
        onRetrySavedJob,
        isLoadingApplications: false,
        applicationsError: false,
        onRetryApplications: vi.fn(),
      });

      const text = flattenText(tree);
      expect(text).toContain('SeekerWorkspace.savedJobUnavailableTitle');
      expect(text).toContain('SeekerWorkspace.savedJobErrorTitle');

      const loadedCards = findElements(
        tree,
        (el) =>
          typeof el.props['job'] === 'object' &&
          el.props['job'] !== null &&
          (el.props['job'] as JobItem).title === 'Saved Outside Feed',
      );
      expect(loadedCards).toHaveLength(1);
      expect(loadedCards[0]!.props['isSaved']).toBe(true);

      const retryBtns = findElements(
        tree,
        (el) =>
          el.type === 'button' &&
          flattenText(el.props['children'] as React.ReactNode).includes('SeekerWorkspace.retry'),
      );
      expect(retryBtns).toHaveLength(1);
      (retryBtns[0]!.props['onClick'] as () => void)();
      expect(onRetrySavedJob).toHaveBeenCalledWith('error-slug');

      const removeBtns = findElements(
        tree,
        (el) =>
          el.type === 'button' &&
          flattenText(el.props['children'] as React.ReactNode).includes(
            'SeekerWorkspace.removeSavedJob',
          ),
      );
      expect(removeBtns).toHaveLength(2);
      (removeBtns[0]!.props['onClick'] as () => void)();
      expect(onToggleSaveJob).toHaveBeenCalledWith('gone-slug');
    });
  });

  describe('2. Interviews & counts plus selected/rejected timeline', () => {
    it('counts interview_scheduled applications even without interviewDate', () => {
      const scheduledNoDate = makeApp({ id: 'a1', status: 'interview_scheduled' });
      const datedInterview = makeApp({
        id: 'a2',
        status: 'shortlisted',
        interviewDate: '2026-12-25',
      });
      const regularApplied = makeApp({ id: 'a3', status: 'applied' });

      expect(isInterviewApplication(scheduledNoDate)).toBe(true);
      expect(isInterviewApplication(datedInterview)).toBe(true);
      expect(isInterviewApplication(regularApplied)).toBe(false);

      const tree = SeekerMyJobsTab({
        activeSubTab: 'interviews',
        onSelectSubTab: vi.fn(),
        applications: [scheduledNoDate, datedInterview, regularApplied],
        jobs: [],
        savedJobIds: [],
        savedJobStates: {},
        onToggleSaveJob: vi.fn(),
        onRetrySavedJob: vi.fn(),
        isLoadingApplications: false,
        applicationsError: false,
        onRetryApplications: vi.fn(),
      });

      const text = flattenText(tree);
      expect(text).toContain('SeekerWorkspace.myJobsTabInterviews (2)');
    });

    it('renders interview_scheduled pending-date banner, selected notice, and rejected notice', () => {
      const tree = SeekerApplicationsList({
        myApplications: [
          makeApp({ id: 'a1', status: 'interview_scheduled' }),
          makeApp({ id: 'a2', status: 'selected' }),
          makeApp({ id: 'a3', status: 'rejected' }),
        ],
      });

      const text = flattenText(tree);
      expect(text).toContain('SeekerWorkspace.interviewDatePending');
      expect(text).toContain('SeekerWorkspace.statusSelectedNotice');
      expect(text).toContain('SeekerWorkspace.statusRejectedNotice');
    });
  });

  describe('3. Feed relevance scoring & ranking', () => {
    it('ranks jobs matching profile skills, category, and location higher than unrelated jobs', () => {
      const profile = makeProfile({
        skills: ['Wiring', 'PLC'],
        preferredCategories: ['manufacturing'],
        preferredLocations: ['Indore'],
        city: 'Indore',
      });
      const strongMatch = makeJob({
        id: 'j-match',
        slug: 'j-match',
        title: 'PLC Wiring Technician',
        category: 'manufacturing',
        location: 'Indore',
        district: 'Indore',
        skills: ['Wiring', 'PLC'],
      });
      const weakMatch = makeJob({
        id: 'j-weak',
        slug: 'j-weak',
        title: 'Sales Executive',
        category: 'sales_operations',
        location: 'Jaipur',
        district: 'Jaipur',
        skills: ['Cold Calling'],
      });

      expect(scoreJobRelevance(strongMatch, profile)).toBeGreaterThan(
        scoreJobRelevance(weakMatch, profile),
      );

      const ranked = rankJobsForFeed([weakMatch, strongMatch], 'for-you', profile);
      expect(ranked[0]?.slug).toBe('j-match');
    });

    it('prioritizes preferred location jobs for nearby feed', () => {
      const profile = makeProfile({ preferredLocations: ['Ujjain'], city: 'Indore' });
      const older = new Date(Date.now() - 86_400_000 * 5).toISOString();
      const newer = new Date().toISOString();
      const farNew = makeJob({ slug: 'far', location: 'Mumbai', district: 'Mumbai', postedDate: newer });
      const nearOld = makeJob({ slug: 'near', location: 'Ujjain', district: 'Ujjain', postedDate: older });

      const ranked = rankJobsForFeed([farNew, nearOld], 'nearby', profile);
      expect(ranked[0]?.slug).toBe('near');
    });
  });

  describe('4. Profile gating, stale feed guards & language localization', () => {
    it('gates profile creation on confirmed missing status and protects edits from late fetches', () => {
      const workspaceSource = readFileSync(
        resolve(__dirname, '../src/components/workspaces/SeekerWorkspace.tsx'),
        'utf-8',
      );
      const hookSource = readFileSync(
        resolve(__dirname, '../src/components/workspaces/seeker/useSeekerWorkspace.ts'),
        'utf-8',
      );

      expect(workspaceSource).toContain("profileStatus === 'missing'");
      expect(workspaceSource).toContain('profileError');
      expect(hookSource).toContain('feedRequestSeqRef');
      expect(hookSource).toContain('hasEditedProfileRef');
      expect(hookSource).toContain('isEditingRef');
      expect(hookSource).toContain('AbortController');
    });

    it('localizes language toggle in WorkspaceShell and maintains en/hi message key parity', () => {
      const shellSource = readFileSync(
        resolve(__dirname, '../src/components/workspaces/WorkspaceShell.tsx'),
        'utf-8',
      );
      const switcherSource = readFileSync(
        resolve(__dirname, '../src/components/language-switcher.tsx'),
        'utf-8',
      );
      expect(shellSource).not.toContain('Switch to English');
      expect(shellSource).not.toContain('हिंदी भाषा चुनें');
      expect(shellSource).toContain('<LanguageSwitcher');
      expect(switcherSource).toContain("nav('switchLanguageAria')");
      expect(switcherSource).toContain("nav('switchLanguageLabel')");

      const enSeeker = Object.keys(enMessages.SeekerWorkspace).sort();
      const hiSeeker = Object.keys(hiMessages.SeekerWorkspace).sort();
      expect(enSeeker).toEqual(hiSeeker);
      for (const key of [
        'switchLanguageLabel',
        'switchLanguageAria',
        'savedJobUnavailableTitle',
        'savedJobUnavailableDesc',
        'savedJobErrorTitle',
        'savedJobErrorDesc',
        'removeSavedJob',
        'interviewDatePending',
        'statusSelectedNotice',
        'statusRejectedNotice',
      ]) {
        expect(enSeeker).toContain(key);
      }
    });
  });
});
