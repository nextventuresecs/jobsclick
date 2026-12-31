import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { PortfolioItem } from '@indian-job-portal/validation';
import enMessages from '../messages/en.json';

vi.mock('next-intl', () => ({
  useTranslations: (ns: string) => {
    const dict: Record<string, string> =
      ns === 'SeekerWorkspace' ? enMessages.SeekerWorkspace : {};
    return (key: string, values?: Record<string, string | number>) => {
      const template = dict[key] ?? `${ns}.${key}`;
      if (!values) return template;
      return template.replace(/\{(\w+)\}/g, (_, token: string) =>
        String(values[token] ?? `{${token}}`),
      );
    };
  },
}));

import {
  ProjectShowcaseCard,
  ProjectsShowcaseSection,
} from '../src/components/workspaces/seeker/ProjectShowcaseCard';

const baseItem: PortfolioItem = {
  id: 'proj-1',
  title: 'Solar Switchgear Panel Upgrade',
  projectType: 'personal',
  description: 'Commissioned a 3-phase switchgear panel upgrade for a manufacturing bay.',
  mediaUrls: [],
  isOngoing: false,
  skills: ['PLC', 'AutoCAD', 'Switchgear', 'Safety', 'Wiring', 'Testing', 'ExtraSkill'],
  completedMonth: 3,
  completedYear: 2025,
  clientName: 'Confidential Motors Ltd',
  clientDisplayConfirmed: false,
  visibility: 'public',
  isFeatured: false,
  sortOrder: 0,
};

describe('ProjectShowcaseCard', () => {
  it('never renders clientName unless clientDisplayConfirmed is true', () => {
    const unconfirmedHtml = renderToStaticMarkup(
      <ProjectShowcaseCard item={baseItem} />,
    );
    expect(unconfirmedHtml).not.toContain('Confidential Motors Ltd');

    const confirmedHtml = renderToStaticMarkup(
      <ProjectShowcaseCard
        item={{ ...baseItem, clientDisplayConfirmed: true }}
      />,
    );
    expect(confirmedHtml).toContain('Confidential Motors Ltd');
  });

  it('blocks unsafe externalUrl values (javascript:, tel:, wa.me)', () => {
    const unsafeUrls = [
      'javascript:alert(1)',
      'tel:+919876543210',
      'https://wa.me/919876543210',
    ];

    for (const externalUrl of unsafeUrls) {
      const html = renderToStaticMarkup(
        <ProjectShowcaseCard item={{ ...baseItem, externalUrl }} />,
      );
      expect(html).not.toContain(enMessages.SeekerWorkspace.projectViewLink);
      expect(html).not.toContain(`href="${externalUrl}"`);
    }

    const safeHtml = renderToStaticMarkup(
      <ProjectShowcaseCard
        item={{ ...baseItem, externalUrl: 'https://example.com/solar-panel' }}
      />,
    );
    expect(safeHtml).toContain(enMessages.SeekerWorkspace.projectViewLink);
    expect(safeHtml).toContain('href="https://example.com/solar-panel"');
    expect(safeHtml).toContain('rel="noopener noreferrer"');
  });

  it('scrubs phone numbers and emails from title and description', () => {
    const html = renderToStaticMarkup(
      <ProjectShowcaseCard
        item={{
          ...baseItem,
          title: 'Panel Wiring call +91 98765 43210',
          description: 'Reach me at rahul@example.com or 9876543210 for diagrams.',
        }}
      />,
    );
    expect(html).not.toContain('98765');
    expect(html).not.toContain('rahul@example.com');
  });

  it('renders Featured badge, completion date, skill limit, and fallback SVG', () => {
    const html = renderToStaticMarkup(
      <ProjectShowcaseCard
        item={{ ...baseItem, isFeatured: true }}
        featured={true}
      />,
    );
    expect(html).toContain(enMessages.SeekerWorkspace.projectFeaturedBadge);
    expect(html).toContain('03/2025');
    expect(html).toContain('tabular-nums');
    expect(html).toContain('md:aspect-[21/9]');
    expect(html).toContain('<svg');
    expect(html).not.toContain('ExtraSkill');
    expect(html).toContain('+1');
  });

  it('renders empty state cleanly in ProjectsShowcaseSection', () => {
    const html = renderToStaticMarkup(
      <ProjectsShowcaseSection items={[]} editable={true} onAdd={vi.fn()} />,
    );
    expect(html).toContain('Projects &amp; portfolio');
    expect(html).toContain(enMessages.SeekerWorkspace.projectsSubheading);
    expect(html).toContain(enMessages.SeekerWorkspace.projectsEmptyHint);
    expect(html).toContain(enMessages.SeekerWorkspace.projectAddCta);
    expect(html).toContain('border-dashed');
  });
});
