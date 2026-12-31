import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { PortfolioItem } from '@indian-job-portal/validation';
import enMessages from '../messages/en.json';
import hiMessages from '../messages/hi.json';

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

import { VisibilityToggleBar } from '../src/components/workspaces/seeker/VisibilityToggleBar';
import { ShareProfileSheet } from '../src/components/workspaces/seeker/ShareProfileSheet';
import { ProjectEditorDrawer } from '../src/components/workspaces/seeker/ProjectEditorDrawer';

const defaultSections = {
  projects: true,
  skills: true,
  experience: true,
  education: true,
  certifications: true,
  social: true,
  institutionBadge: false,
};

const samplePublicProject: PortfolioItem = {
  id: 'proj-1',
  slug: 'inventory-sync',
  title: 'Inventory Sync Engine',
  summary: 'Automated warehouse stock reconciliation API.',
  projectType: 'work',
  mediaUrls: [],
  skills: ['Node.js'],
  clientDisplayConfirmed: false,
  isOngoing: false,
  visibility: 'public',
  isFeatured: true,
  sortOrder: 0,
};

describe('Step 1 UI: Public portfolio controls', () => {
  it('has EN/HI parity for all new Step 1 visibility and warning keys', () => {
    const requiredKeys = [
      'visibilitySectionProjects',
      'visibilitySaved',
      'visibilitySaveError',
      'visibilityHandleTakenError',
      'visibilityAgeIneligibleError',
      'visibilityNavLabel',
      'availabilityMenuLabel',
      'availabilitySaveError',
      'projectPublicProfilePrivateWarning',
      'projectPublicSectionOffWarning',
      'projectOpenVisibilityCta',
    ] as const;

    const en = enMessages.SeekerWorkspace as Record<string, string>;
    const hi = hiMessages.SeekerWorkspace as Record<string, string>;
    for (const key of requiredKeys) {
      expect(en[key]).toBeTruthy();
      expect(hi[key]).toBeTruthy();
    }
  });

  it('renders VisibilityToggleBar with Featured Projects toggle and indexable unchecked by default', () => {
    const html = renderToStaticMarkup(
      <VisibilityToggleBar
        visibility="public"
        handle="rohan-kulkarni"
        indexable={false}
        publicSections={defaultSections}
        onChange={vi.fn()}
        onSave={vi.fn()}
      />,
    );

    expect(html).toContain('Featured Projects');
    expect(html).toContain('jobsclick.in/p/rohan-kulkarni');
    expect(html).toContain('type="checkbox"');
    expect(html).not.toMatch(/type="checkbox"[^>]*checked=""/);
  });

  it('renders ShareProfileSheet private notice when profile is private', () => {
    const html = renderToStaticMarkup(
      <ShareProfileSheet
        open
        isPublic={false}
        data={{
          fullName: 'Rohan Kulkarni',
          headline: 'Backend Developer',
          location: 'Pune',
          topSkills: ['Node.js'],
          publicUrl: 'https://jobsclick.in/p/rohan-kulkarni',
        }}
        onClose={vi.fn()}
        onRequestMakePublic={vi.fn()}
      />,
    );

    expect(html).toContain(enMessages.SeekerWorkspace.sharePrivateTitle);
    expect(html).toContain(enMessages.SeekerWorkspace.shareMakePublicCta);
  });

  it('warns inside ProjectEditorDrawer when a Public project is on a private profile or Projects is off', () => {
    const privateHtml = renderToStaticMarkup(
      <ProjectEditorDrawer
        open
        userId="u1"
        initialItem={samplePublicProject}
        portfolioHiddenReason="profile_private"
        onClose={vi.fn()}
        onSave={vi.fn(async () => true)}
      />,
    );
    const unescapedPrivate = privateHtml.replace(/&#x27;/g, "'");
    expect(unescapedPrivate).toContain(enMessages.SeekerWorkspace.projectPublicProfilePrivateWarning);

    const sectionOffHtml = renderToStaticMarkup(
      <ProjectEditorDrawer
        open
        userId="u1"
        initialItem={samplePublicProject}
        portfolioHiddenReason="projects_section_off"
        onClose={vi.fn()}
        onSave={vi.fn(async () => true)}
      />,
    );
    expect(sectionOffHtml).toContain(enMessages.SeekerWorkspace.projectPublicSectionOffWarning);
  });
});
