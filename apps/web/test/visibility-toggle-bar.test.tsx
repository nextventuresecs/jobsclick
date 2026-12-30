import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import enMessages from '../messages/en.json';
import hiMessages from '../messages/hi.json';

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
  VisibilityToggleBar,
  isValidPortfolioHandle,
  type PublicPortfolioSections,
} from '../src/components/workspaces/seeker/VisibilityToggleBar';

const defaultSections: PublicPortfolioSections = {
  projects: true,
  showcase: true,
  skills: true,
  experience: true,
  education: false,
  certifications: true,
  social: false,
  institutionBadge: true,
};

describe('VisibilityToggleBar', () => {
  it('maintains 100% EN/HI key parity for SeekerWorkspace', () => {
    const enKeys = Object.keys(enMessages.SeekerWorkspace).sort();
    const hiKeys = Object.keys(hiMessages.SeekerWorkspace).sort();
    expect(enKeys).toEqual(hiKeys);
  });

  it('validates portfolio handle format (4–40 lowercase letters, numbers, hyphens)', () => {
    expect(isValidPortfolioHandle('rahul-sharma')).toBe(true);
    expect(isValidPortfolioHandle('ab12')).toBe(true);
    expect(isValidPortfolioHandle('abc')).toBe(false);
    expect(isValidPortfolioHandle('-rahul')).toBe(false);
    expect(isValidPortfolioHandle('rahul-')).toBe(false);
    expect(isValidPortfolioHandle('Rahul')).toBe(false);
    expect(isValidPortfolioHandle('a'.repeat(41))).toBe(false);
  });

  it('renders Private state without handle input and marks Private radio as checked', () => {
    const html = renderToStaticMarkup(
      <VisibilityToggleBar
        visibility="private"
        handle="rahul-sharma"
        indexable={false}
        publicSections={defaultSections}
        onChange={vi.fn()}
      />,
    );

    expect(html).toContain('role="radiogroup"');
    expect(html).toMatch(/aria-checked="true"[^>]*>.*?Private/);
    expect(html).toMatch(/aria-checked="false"[^>]*>.*?Public Portfolio/);
    expect(html).not.toContain('jobsclick.in/p/');
    expect(html).not.toContain('Public portfolios are only available to eligible adult accounts.');
  });

  it('renders Public state with handle input, live URL preview, and Save button', () => {
    const html = renderToStaticMarkup(
      <VisibilityToggleBar
        visibility="public"
        handle="rahul-sharma"
        indexable={true}
        publicSections={defaultSections}
        onChange={vi.fn()}
        onSave={vi.fn()}
      />,
    );

    expect(html).toMatch(/aria-checked="true"[^>]*>.*?Public Portfolio/);
    expect(html).toContain('jobsclick.in/p/');
    expect(html).toContain('Live URL preview: jobsclick.in/p/rahul-sharma');
    expect(html).toContain('checked=""');
    expect(html).toContain('Save visibility');
  });

  it('shows invalid format notice for bad handles when public', () => {
    const html = renderToStaticMarkup(
      <VisibilityToggleBar
        visibility="public"
        handle="ab"
        indexable={false}
        publicSections={defaultSections}
        onChange={vi.fn()}
      />,
    );

    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain(
      'Enter 4–40 lowercase letters, numbers, or hyphens (cannot start or end with a hyphen).',
    );
  });

  it('disables Public Portfolio switch and displays age-eligibility notice when isEligible is false', () => {
    const html = renderToStaticMarkup(
      <VisibilityToggleBar
        visibility="private"
        handle="rahul-sharma"
        indexable={false}
        publicSections={defaultSections}
        isEligible={false}
        onChange={vi.fn()}
      />,
    );

    expect(html).toMatch(/<button[^>]*role="radio"[^>]*disabled=""[^>]*>.*?Public Portfolio/);
    expect(html).toContain('Public portfolios are only available to eligible adult accounts.');
  });

  it('reflects boolean state of all section visibility pill toggles via aria-pressed', () => {
    const html = renderToStaticMarkup(
      <VisibilityToggleBar
        visibility="public"
        handle="rahul-sharma"
        indexable={false}
        publicSections={defaultSections}
        onChange={vi.fn()}
      />,
    );

    expect(html).toMatch(/aria-pressed="true"[^>]*>.*?Featured Projects/);
    expect(html).toMatch(/aria-pressed="true"[^>]*>.*?Skills/);
    expect(html).toMatch(/aria-pressed="true"[^>]*>.*?Experience/);
    expect(html).toMatch(/aria-pressed="false"[^>]*>.*?Education/);
    expect(html).toMatch(/aria-pressed="true"[^>]*>.*?Certifications/);
    expect(html).toMatch(/aria-pressed="false"[^>]*>.*?Social links/);
    expect(html).toMatch(/aria-pressed="true"[^>]*>.*?Institution badge/);
  });

  it('disables Save button when isSaving is true', () => {
    const html = renderToStaticMarkup(
      <VisibilityToggleBar
        visibility="public"
        handle="rahul-sharma"
        indexable={false}
        publicSections={defaultSections}
        isSaving={true}
        onChange={vi.fn()}
        onSave={vi.fn()}
      />,
    );

    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>.*?Saving\.\.\./);
  });
});
