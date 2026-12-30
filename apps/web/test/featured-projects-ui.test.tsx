import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { PortfolioItem } from '@indian-job-portal/validation';
import enMessages from '../messages/en.json';

vi.mock('next-intl', () => ({
  useTranslations: (ns: string) => {
    const dict: Record<string, string> =
      ns === 'SeekerWorkspace' ? (enMessages.SeekerWorkspace as Record<string, string>) : {};
    return (key: string, values?: Record<string, string | number>) => {
      const template = dict[key] ?? `${ns}.${key}`;
      if (!values) return template;
      return template.replace(/\{(\w+)\}/g, (_, token: string) =>
        String(values[token] ?? `{${token}}`),
      );
    };
  },
}));

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
    className?: string;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import {
  FeaturedProjectsSection,
  extractYouTubeThumbnailUrl,
} from '../src/components/workspaces/seeker/FeaturedProjectsSection';
import {
  ProjectEditorDrawer,
  getProjectDraftKey,
} from '../src/components/workspaces/seeker/ProjectEditorDrawer';

function makeProject(overrides: Partial<PortfolioItem> = {}): PortfolioItem {
  return {
    id: overrides.id ?? 'proj-1',
    slug: overrides.slug ?? 'factory-panel-a1b2c3',
    title: overrides.title ?? '3-Phase Factory Panel Upgrade',
    summary: overrides.summary ?? 'Reduced downtime by 40% across 3 shifts.',
    projectType: overrides.projectType ?? 'work',
    mediaUrls: overrides.mediaUrls ?? [],
    skills: overrides.skills ?? ['PLC Wiring', 'AutoCAD', 'Safety Audit', 'SCADA', 'ExtraSkill'],
    clientDisplayConfirmed: overrides.clientDisplayConfirmed ?? false,
    isOngoing: overrides.isOngoing ?? false,
    visibility: overrides.visibility ?? 'public',
    isFeatured: overrides.isFeatured ?? true,
    sortOrder: overrides.sortOrder ?? 0,
    ...overrides,
  };
}

describe('FeaturedProjectsSection', () => {
  it('renders up to 3 featured projects and shows View all count for remaining items', () => {
    const items = [
      makeProject({ id: 'p1', slug: 'p1-aaa', title: 'Project One', isFeatured: true, sortOrder: 0 }),
      makeProject({ id: 'p2', slug: 'p2-bbb', title: 'Project Two', isFeatured: true, sortOrder: 1 }),
      makeProject({ id: 'p3', slug: 'p3-ccc', title: 'Project Three', isFeatured: true, sortOrder: 2 }),
      makeProject({ id: 'p4', slug: 'p4-ddd', title: 'Project Four', isFeatured: false, sortOrder: 3 }),
    ];

    const html = renderToStaticMarkup(
      <FeaturedProjectsSection items={items} handle="ananya-k" />,
    );

    expect(html).toContain('Project One');
    expect(html).toContain('Project Two');
    expect(html).toContain('Project Three');
    expect(html).not.toContain('Project Four');
    expect(html).toContain('View all (1)');
  });

  it('renders clean typographic card without image when no cover is set and links to case study', () => {
    const item = makeProject({
      title: 'Solar Inverter Retrofit',
      coverPath: undefined,
      role: 'Lead Technician',
      outcome: 'Saved ₹1.2L/month',
    });

    const html = renderToStaticMarkup(
      <FeaturedProjectsSection items={[item]} handle="ananya-k" />,
    );

    expect(html).not.toContain('<img');
    expect(html).toContain('Solar Inverter Retrofit');
    expect(html).toContain('Saved ₹1.2L/month');
    expect(html).toContain('+1');
    expect(html).toContain('/p/ananya-k/projects/factory-panel-a1b2c3');
  });

  it('renders cover via access-checked media route when coverPath is present', () => {
    const item = makeProject({
      coverPath: 'seekers/user-1/projects/cover.jpg',
    });
    const html = renderToStaticMarkup(
      <FeaturedProjectsSection items={[item]} handle="ananya-k" />,
    );
    expect(html).toContain(
      '/api/profiles/p/ananya-k/projects/factory-panel-a1b2c3/media/cover',
    );
  });

  it('scrubs phone numbers and emails from visible project text and blocks unsafe URLs', () => {
    const item = makeProject({
      title: 'Call 9876543210 test@example.com',
      liveUrl: 'https://example.com/demo',
      repoUrl: 'http://example.com/repo',
      externalUrl: undefined,
    });
    const html = renderToStaticMarkup(
      <FeaturedProjectsSection items={[item]} handle="ananya-k" />,
    );
    expect(html).not.toContain('9876543210');
    expect(html).not.toContain('test@example.com');
    expect(html).toContain('https://example.com/demo');
    expect(html).toContain('http://example.com/repo');
  });

  it('renders empty, loading, and error states cleanly', () => {
    const loadingHtml = renderToStaticMarkup(
      <FeaturedProjectsSection items={[]} isLoading />,
    );
    expect(loadingHtml).toContain('Loading projects...');

    const errorHtml = renderToStaticMarkup(
      <FeaturedProjectsSection items={[]} errorMessage="Load failed" onRetry={() => undefined} />,
    );
    expect(errorHtml).toContain('Load failed');
    expect(errorHtml).toContain('Try again');

    const emptyHtml = renderToStaticMarkup(
      <FeaturedProjectsSection items={[]} editable onAdd={() => undefined} />,
    );
    expect(emptyHtml).toContain('Showcase your best work');
    expect(emptyHtml).toContain('Add project');
  });

  it('shows Signed-in employers label (never verified) in owner preview', () => {
    const item = makeProject({ visibility: 'employers_only' });
    const html = renderToStaticMarkup(
      <FeaturedProjectsSection items={[item]} showVisibilityBadges />,
    );
    expect(html).toContain('Signed-in employers');
    expect(html.toLowerCase()).not.toContain('verified employer');
  });

  it('auto-previews YouTube thumbnail when no cover is set (zero SSRF)', () => {
    expect(extractYouTubeThumbnailUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe(
      'https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    );
    expect(extractYouTubeThumbnailUrl('https://youtu.be/dQw4w9WgXcQ')).toBe(
      'https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    );
    expect(extractYouTubeThumbnailUrl('https://example.com/not-youtube')).toBeNull();
    expect(extractYouTubeThumbnailUrl('javascript:alert(1)')).toBeNull();

    const item = makeProject({
      coverPath: undefined,
      videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    });
    const html = renderToStaticMarkup(<FeaturedProjectsSection items={[item]} />);
    expect(html).toContain('https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
  });

  it('shows Read case study toggle when case-study details exist even without a public handle', () => {
    const withDetails = makeProject({
      problem: 'Manual spreadsheets caused errors.',
      contribution: 'Built automated reconciliation service.',
    });
    const withHtml = renderToStaticMarkup(
      <FeaturedProjectsSection items={[withDetails]} />,
    );
    expect(withHtml).toContain('Read case study');

    const minimal = makeProject({
      problem: undefined,
      contribution: undefined,
      description: undefined,
      teamMode: undefined,
      startDate: undefined,
      skills: ['Python'],
    });
    const minHtml = renderToStaticMarkup(
      <FeaturedProjectsSection items={[minimal]} />,
    );
    expect(minHtml).not.toContain('Read case study');
  });
});

describe('ProjectEditorDrawer', () => {
  it('renders visibility selector beside Publish on Step 1 defaulting to only_me', () => {
    const html = renderToStaticMarkup(
      <ProjectEditorDrawer
        open
        userId="user-123"
        onClose={() => undefined}
        onSave={vi.fn().mockResolvedValue(true)}
      />,
    );

    expect(html).toContain('Who can see this');
    expect(html).toContain('Only me');
    expect(html).toContain('Signed-in employers');
    expect(html).toContain('Public');
    expect(html).toContain('Publish project');
    expect(html).toContain('selected=""');
  });

  it('keys local drafts by userId and project id', () => {
    expect(getProjectDraftKey('user-a', null)).toBe('jobsclick:project-draft:v1:user-a:new');
    expect(getProjectDraftKey('user-b', 'proj-9')).toBe('jobsclick:project-draft:v1:user-b:proj-9');
  });
});
