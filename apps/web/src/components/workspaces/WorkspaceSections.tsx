'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import type { LucideIcon } from 'lucide-react';

interface WorkspaceSectionsProps<Section extends string> {
  readonly activeSection: Section;
  readonly onChange: (section: Section) => void;
  readonly sections: readonly { readonly id: Section; readonly label: string; readonly icon: LucideIcon }[];
}

export function WorkspaceSections<Section extends string>({ activeSection, onChange, sections }: WorkspaceSectionsProps<Section>) {
  const t = useTranslations('Navigation');

  return (
    <nav aria-label={t('workspaceSections')} className="rounded-xl border border-surface-border bg-white p-2">
      <label className="flex items-center gap-3 px-1 text-sm font-medium text-charcoal-dark md:hidden">
        <span className="sr-only">{t('workspaceSections')}</span>
        <select
          value={activeSection}
          onChange={(event) => {
            const next = sections.find(({ id }) => id === event.target.value);
            if (next) onChange(next.id);
          }}
          className="min-h-11 w-full min-w-0 rounded-lg border border-surface-border bg-gray-soft px-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal"
        >
          {sections.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <div className="hidden flex-wrap gap-1.5 md:flex">
        {sections.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => onChange(id)}
            aria-current={activeSection === id ? 'page' : undefined}
            className={`flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold motion-safe:transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal ${
              activeSection === id ? 'bg-brand-orange-subtle text-charcoal-dark' : 'text-gray-text hover:bg-gray-soft'
            }`}
          >
            <Icon aria-hidden="true" className={`size-4 shrink-0 ${activeSection === id ? 'text-brand-orange' : ''}`} />
            {label}
          </button>
        ))}
      </div>
    </nav>
  );
}
