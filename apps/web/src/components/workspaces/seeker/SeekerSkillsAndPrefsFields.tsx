'use client';

import { industryCategoryValues, type JobCategory } from '@indian-job-portal/validation';
import React, { useId, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Plus, Search, X } from 'lucide-react';
import type { SeekerFormData } from './seekerFormTypes';

interface SeekerSkillsAndPrefsFieldsProps {
  preferencesOnly?: boolean;
  mode?: 'full' | 'interests' | 'locations';
  formData: SeekerFormData;
  updateField: <K extends keyof SeekerFormData>(key: K, value: SeekerFormData[K]) => void;
}

export function SeekerSkillsAndPrefsFields({
  formData,
  updateField,
  preferencesOnly,
  mode = 'full',
}: SeekerSkillsAndPrefsFieldsProps) {
  const t = useTranslations('SeekerWorkspace');
  const categoryT = useTranslations('Categories');
  const categories = formData.formCategories ?? [];
  const id = useId();
  const [sectorQuery, setSectorQuery] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const showInterests = mode === 'full' || mode === 'interests';
  const showSkills = mode === 'full' && !preferencesOnly;
  const showLocations = mode === 'full' || mode === 'locations';

  const filteredSectors = useMemo(() => {
    const q = sectorQuery.trim().toLowerCase();
    return industryCategoryValues.filter((cat) => {
      if (categories.includes(cat)) return false;
      if (!q) return true;
      const label = categoryT(cat).toLowerCase();
      return label.includes(q) || cat.toLowerCase().replace(/_/g, ' ').includes(q);
    });
  }, [categories, categoryT, sectorQuery]);

  const addSector = (cat: JobCategory) => {
    if (categories.includes(cat)) return;
    updateField('formCategories', [...categories, cat]);
    setSectorQuery('');
    setActiveIndex(0);
    setShowSuggestions(true);
    inputRef.current?.focus();
  };

  const removeSector = (cat: JobCategory) => {
    updateField(
      'formCategories',
      categories.filter((c) => c !== cat),
    );
  };

  const handleSectorKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setShowSuggestions(true);
      setActiveIndex((prev) =>
        filteredSectors.length === 0 ? 0 : (prev + 1) % filteredSectors.length,
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setShowSuggestions(true);
      setActiveIndex((prev) =>
        filteredSectors.length === 0
          ? 0
          : (prev - 1 + filteredSectors.length) % filteredSectors.length,
      );
    } else if (e.key === 'Enter') {
      if (showSuggestions && filteredSectors.length > 0) {
        e.preventDefault();
        const choice = filteredSectors[activeIndex] ?? filteredSectors[0];
        if (choice) addSector(choice);
      }
    } else if (e.key === 'Escape') {
      if (showSuggestions) {
        e.stopPropagation();
        setShowSuggestions(false);
      }
    }
  };

  const inputClass =
    'min-h-11 min-w-0 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 transition-colors placeholder:text-slate-400 hover:border-slate-300 focus:border-[#C2410C] focus:outline-none focus:ring-2 focus:ring-[#C2410C]/20';
  const labelClass = 'mb-1.5 block text-xs font-semibold text-slate-700';
  const listboxId = `${id}-sector-listbox`;

  return (
    <div className="space-y-7">
      {showInterests && (
        <fieldset className="space-y-3">
          <legend className="w-full border-b border-slate-100 pb-2.5 text-sm font-semibold tracking-tight text-slate-900">
            {t('preferredSectors')}
          </legend>

          {categories.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {categories.map((category) => (
                <span
                  key={category}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[#C2410C]/40 bg-orange-50 pl-3 pr-1.5 text-xs font-semibold text-[#9A3412]"
                >
                  <span>{categoryT(category)}</span>
                  <button
                    type="button"
                    aria-label={`${t('removeSectorLabel')} ${categoryT(category)}`}
                    onClick={() => removeSector(category)}
                    className="grid size-6 place-items-center rounded-full text-[#9A3412] transition-colors hover:bg-orange-200/70 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/30"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="relative">
            <label htmlFor={`${id}-sector-search`} className="sr-only">
              {t('preferredSectors')}
            </label>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            />
            <input
              ref={inputRef}
              id={`${id}-sector-search`}
              type="text"
              role="combobox"
              aria-expanded={showSuggestions}
              aria-autocomplete="list"
              aria-controls={listboxId}
              autoComplete="off"
              value={sectorQuery}
              placeholder={t('sectorSearchPlaceholder')}
              onFocus={() => setShowSuggestions(true)}
              onBlur={() => {
                // Allow click on suggestion before closing
                setTimeout(() => setShowSuggestions(false), 120);
              }}
              onChange={(e) => {
                setSectorQuery(e.target.value);
                setActiveIndex(0);
                setShowSuggestions(true);
              }}
              onKeyDown={handleSectorKeyDown}
              className={`${inputClass} pl-10`}
            />

            {showSuggestions && (
              <ul
                id={listboxId}
                role="listbox"
                aria-label={t('preferredSectors')}
                className="mt-2 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 divide-y divide-slate-100"
              >
                {filteredSectors.length === 0 ? (
                  <li className="px-3 py-2.5 text-xs text-slate-500">
                    {t('sectorNoMatches')}
                  </li>
                ) : (
                  filteredSectors.map((category, idx) => {
                    const isActive = idx === activeIndex;
                    return (
                      <li key={category} role="option" aria-selected={isActive}>
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            addSector(category);
                          }}
                          className={`flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-orange-50 font-semibold text-[#9A3412]'
                              : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                          }`}
                        >
                          <span>{categoryT(category)}</span>
                          <Plus className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })
                )}
              </ul>
            )}
          </div>
        </fieldset>
      )}

      {showSkills && (
        <div className="space-y-4">
          <h4 className="border-b border-slate-100 pb-2.5 text-sm font-semibold tracking-tight text-slate-900">
            {t('secSkills')}
          </h4>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor={`${id}-formExperienceYears`} className={labelClass}>
                {t('labelExpYears')}
              </label>
              <input
                id={`${id}-formExperienceYears`}
                type="number"
                min="0"
                step="0.5"
                value={formData.formExperienceYears}
                onChange={(e) => updateField('formExperienceYears', Number(e.target.value))}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>

            <div>
              <label htmlFor={`${id}-formCurrentRole`} className={labelClass}>
                {t('labelCurrentRole')}
              </label>
              <input
                id={`${id}-formCurrentRole`}
                type="text"
                value={formData.formCurrentRole}
                onChange={(e) => updateField('formCurrentRole', e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor={`${id}-formLanguagesInput`} className={labelClass}>
                {t('labelLanguages')}
              </label>
              <input
                id={`${id}-formLanguagesInput`}
                type="text"
                value={formData.formLanguagesInput}
                onChange={(e) => updateField('formLanguagesInput', e.target.value)}
                className={inputClass}
              />
            </div>

            <div className="sm:col-span-3">
              <label htmlFor={`${id}-formSkillsInput`} className={labelClass}>
                {t('labelTradeSkills')}
              </label>
              <input
                id={`${id}-formSkillsInput`}
                type="text"
                placeholder={t('skillsExample')}
                value={formData.formSkillsInput}
                onChange={(e) => updateField('formSkillsInput', e.target.value)}
                className={inputClass}
              />
            </div>

            <div className="sm:col-span-3">
              <label htmlFor={`${id}-formBio`} className={labelClass}>
                {t('secBio')}
              </label>
              <textarea
                id={`${id}-formBio`}
                rows={4}
                maxLength={5000}
                value={formData.formBio}
                onChange={(e) => updateField('formBio', e.target.value)}
                className={inputClass}
              />
              <p className="mt-1 text-right text-[11px] font-medium tabular-nums text-slate-400">
                {formData.formBio.length}/5000
              </p>
            </div>
          </div>
        </div>
      )}

      {showLocations && (
        <div className="space-y-4">
          <h4 className="border-b border-slate-100 pb-2.5 text-sm font-semibold tracking-tight text-slate-900">
            {t('labelRelocate')}
          </h4>
          <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={`${id}-formLocationsInput`} className={labelClass}>
                {t('labelPreferredLocations')}
              </label>
              <input
                id={`${id}-formLocationsInput`}
                type="text"
                value={formData.formLocationsInput}
                onChange={(e) => updateField('formLocationsInput', e.target.value)}
                className={inputClass}
              />
            </div>

            <label
              htmlFor="relocate-checkbox"
              className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-all duration-150 ${
                formData.formWillingToRelocate
                  ? 'border-[#C2410C]/50 bg-orange-50/70 text-slate-900'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
              }`}
            >
              <input
                type="checkbox"
                id="relocate-checkbox"
                checked={formData.formWillingToRelocate}
                onChange={(e) => updateField('formWillingToRelocate', e.target.checked)}
                className="h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 text-[#C2410C] focus:ring-[#C2410C]"
              />
              <span>{t('labelRelocateCheckbox')}</span>
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
