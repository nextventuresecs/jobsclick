'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  Award,
  Briefcase,
  Check,
  FileText,
  FolderPlus,
  GraduationCap,
  Link2,
  MapPin,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Tag,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import type { EditableProfileSection } from './profileV2Helpers';

export interface AddProfileSectionDropdownProps {
  readonly onSelectSection: (section: EditableProfileSection) => void;
  readonly completed?: Partial<Record<EditableProfileSection, boolean>>;
}

interface MenuEntry {
  readonly section: EditableProfileSection;
  readonly labelKey: string;
  readonly Icon: LucideIcon;
}

const CORE_ITEMS: readonly MenuEntry[] = [
  { section: 'about', labelKey: 'secBio', Icon: FileText },
  { section: 'projects', labelKey: 'projectAddCta', Icon: FolderPlus },
  { section: 'experience', labelKey: 'addExperienceTitle', Icon: Briefcase },
  { section: 'education', labelKey: 'addEducationTitle', Icon: GraduationCap },
  { section: 'certifications', labelKey: 'addCertificationTitle', Icon: Award },
  { section: 'skills', labelKey: 'secSkills', Icon: Wrench },
];

const MORE_ITEMS: readonly MenuEntry[] = [
  { section: 'interests', labelKey: 'preferredSectors', Icon: Tag },
  { section: 'locations', labelKey: 'preferredLocationsHeading', Icon: MapPin },
  { section: 'preferences', labelKey: 'workPrefsHeading', Icon: SlidersHorizontal },
  { section: 'social', labelKey: 'socialLinksHeading', Icon: Link2 },
  { section: 'privacy', labelKey: 'v2PrivacySectionTitle', Icon: ShieldCheck },
];

/**
 * LinkedIn-style "+" dropdown on the seeker profile header.
 * Groups core profile sections and additional settings so users can
 * jump straight into the focused single-item modal for any section.
 */
export function AddProfileSectionDropdown({
  onSelectSection,
  completed,
}: AddProfileSectionDropdownProps) {
  const t = useTranslations('SeekerWorkspace');
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleSelect = (section: EditableProfileSection) => {
    setOpen(false);
    onSelectSection(section);
  };

  const renderGroup = (items: readonly MenuEntry[]) => (
    <div className="space-y-0.5">
      {items.map(({ section, labelKey, Icon }) => {
        const isDone = Boolean(completed?.[section]);
        return (
          <button
            key={section}
            type="button"
            role="menuitem"
            onClick={() => handleSelect(section)}
            className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25"
          >
            <span className="flex min-w-0 items-center gap-3">
              <Icon className="h-4 w-4 shrink-0 text-slate-500" aria-hidden={true} />
              <span className="truncate">{t(labelKey)}</span>
            </span>
            {isDone && (
              <Check className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden={true} />
            )}
          </button>
        );
      })}
    </div>
  );

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('addSectionMenuLabel')}
        title={t('addSectionMenuLabel')}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-[#C2410C] text-white transition-colors hover:bg-[#9A3412] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/35"
      >
        <Plus
          className={`h-4 w-4 transition-transform duration-150 ${open ? 'rotate-45' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label={t('addSectionMenuLabel')}
          className="absolute right-0 top-12 z-40 max-h-[70vh] w-64 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-[0_16px_40px_-12px_rgba(15,23,42,0.2)]"
        >
          <p className="px-3 pb-1 pt-1.5 text-xs font-semibold text-slate-500">
            {t('addSectionCoreHeading')}
          </p>
          {renderGroup(CORE_ITEMS)}

          <div className="my-2 border-t border-slate-100" />

          <p className="px-3 pb-1 pt-0.5 text-xs font-semibold text-slate-500">
            {t('addSectionMoreHeading')}
          </p>
          {renderGroup(MORE_ITEMS)}
        </div>
      )}
    </div>
  );
}
