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
  ProjectEditorModal,
  validateProjectDraft,
  type ProjectEditorDraft,
} from '../src/components/workspaces/seeker/ProjectEditorModal';

function makeDraft(overrides: Partial<ProjectEditorDraft> = {}): ProjectEditorDraft {
  return {
    title: '3-Phase Factory Panel Upgrade',
    description: 'Redesigned control wiring and reduced downtime by 22%.',
    mediaUrlsText: 'https://cdn.example.com/panel-1.jpg',
    externalUrl: 'https://example.com/case-study',
    skillsText: 'PLC Wiring, AutoCAD, Safety Audit',
    completedMonth: '8',
    completedYear: '2025',
    clientName: '',
    clientDisplayConfirmed: false,
    isFeatured: true,
    ...overrides,
  };
}

const sampleItem: PortfolioItem = {
  id: 'proj-1',
  title: 'Solar Pump Retrofit',
  projectType: 'personal',
  description: 'Installed MPPT inverter and telemetry module.',
  mediaUrls: ['https://cdn.example.com/solar.jpg'],
  externalUrl: 'https://example.com/solar',
  isOngoing: false,
  skills: ['Solar', 'Wiring'],
  completedMonth: 3,
  completedYear: 2024,
  clientName: 'Apex Agro Pvt Ltd',
  clientDisplayConfirmed: true,
  visibility: 'public',
  isFeatured: true,
  sortOrder: 2,
};

describe('ProjectEditorModal', () => {
  it('returns null (empty markup) when closed', () => {
    const html = renderToStaticMarkup(
      <ProjectEditorModal open={false} onClose={vi.fn()} onSave={vi.fn()} />,
    );
    expect(html).toBe('');
  });

  it('validates against empty title, unsafe URLs, and unconfirmed clientName', () => {
    expect(validateProjectDraft(makeDraft({ title: '   ' }))).toEqual({
      ok: false,
      errorCode: 'invalid',
    });

    expect(
      validateProjectDraft(makeDraft({ externalUrl: 'javascript:alert(1)' })),
    ).toEqual({
      ok: false,
      errorCode: 'invalid',
    });

    expect(
      validateProjectDraft(makeDraft({ mediaUrlsText: 'javascript:alert(1)' })),
    ).toEqual({
      ok: false,
      errorCode: 'invalid',
    });

    expect(
      validateProjectDraft(
        makeDraft({
          clientName: 'Apex Engineering Pvt Ltd',
          clientDisplayConfirmed: false,
        }),
      ),
    ).toEqual({
      ok: false,
      errorCode: 'client_permission',
    });

    const valid = validateProjectDraft(
      makeDraft({
        clientName: 'Apex Engineering Pvt Ltd',
        clientDisplayConfirmed: true,
      }),
    );
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.item.title).toBe('3-Phase Factory Panel Upgrade');
      expect(valid.item.skills).toEqual(['PLC Wiring', 'AutoCAD', 'Safety Audit']);
      expect(valid.item.completedMonth).toBe(8);
      expect(valid.item.completedYear).toBe(2025);
      expect(valid.item.clientDisplayConfirmed).toBe(true);
      expect(valid.item.isFeatured).toBe(true);
    }
  });

  it('renders all LinkedIn-style project fields when open with aria-modal="true"', () => {
    const html = renderToStaticMarkup(
      <ProjectEditorModal open={true} onClose={vi.fn()} onSave={vi.fn()} />,
    );

    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain(enMessages.SeekerWorkspace.projectCreateTitle);
    expect(html).toContain(enMessages.SeekerWorkspace.projectTitleLabel);
    expect(html).toContain(enMessages.SeekerWorkspace.projectDescLabel);
    expect(html).toContain('0/1500');
    expect(html).toContain(enMessages.SeekerWorkspace.projectMediaLabel);
    expect(html).toContain(enMessages.SeekerWorkspace.projectExternalUrlLabel);
    expect(html).toContain(
      enMessages.SeekerWorkspace.projectSkillsLabel.replaceAll('&', '&amp;'),
    );
    expect(html).toContain(enMessages.SeekerWorkspace.projectCompletedMonthLabel);
    expect(html).toContain(enMessages.SeekerWorkspace.projectCompletedYearLabel);
    expect(html).toContain(enMessages.SeekerWorkspace.projectClientNameLabel);
    expect(html).toContain(enMessages.SeekerWorkspace.projectFeaturedLabel);
    expect(html).not.toContain(enMessages.SeekerWorkspace.projectClientConfirmLabel);
  });

  it('shows edit title and client confirmation checkbox when editing an item with clientName', () => {
    const html = renderToStaticMarkup(
      <ProjectEditorModal
        open={true}
        initialItem={sampleItem}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />,
    );

    expect(html).toContain(enMessages.SeekerWorkspace.projectEditTitle);
    expect(html).toContain('Solar Pump Retrofit');
    expect(html).toContain('Apex Agro Pvt Ltd');
    expect(html).toContain(enMessages.SeekerWorkspace.projectClientConfirmLabel);
    expect(html).toContain('tabular-nums');
  });
});
