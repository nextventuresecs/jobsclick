'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { MapPin, Search } from 'lucide-react';

interface SeekerHeroSearchBannerProps {
  readonly fullName?: string;
  readonly defaultCity?: string;
}

export function SeekerHeroSearchBanner({
  fullName,
  defaultCity = '',
}: SeekerHeroSearchBannerProps) {
  const t = useTranslations('SeekerWorkspace');
  const locale = useLocale();
  const router = useRouter();
  const [keyword, setKeyword] = useState('');
  const [city, setCity] = useState(defaultCity);

  const firstName = fullName?.trim().split(/\s+/)[0] || '';
  const jobsPath = locale === 'hi' ? '/hi/jobs' : '/jobs';

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (keyword.trim()) params.set('keyword', keyword.trim());
    if (city.trim()) params.set('city', city.trim());
    const query = params.toString();
    router.push(query ? `${jobsPath}?${query}` : jobsPath);
  };

  return (
    <section className="relative overflow-hidden rounded-2xl border border-[#F6DFCC] bg-gradient-to-br from-[#FFF4EC] via-[#FFEADF] to-[#FFE0C8] px-5 py-6 sm:px-7 sm:py-7">
      {/* Subtle decorative Indian skyline illustration (right side) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 360 150"
        fill="none"
        className="pointer-events-none absolute -bottom-1 right-0 h-32 w-auto opacity-85 sm:h-40"
      >
        <circle cx="268" cy="48" r="30" fill="#FBBF24" fillOpacity="0.45" />
        <path d="M120 150V108H148V150H120Z" fill="#E8B490" fillOpacity="0.55" />
        <path d="M156 150V82H184V150H156Z" fill="#D9946B" fillOpacity="0.6" />
        <path d="M192 150V96H212V150H192Z" fill="#E2A47D" fillOpacity="0.55" />
        <path d="M222 150V76L236 62L250 76V150H222Z" fill="#B45A2E" fillOpacity="0.72" />
        <path d="M254 150V66C254 52 272 44 282 34C292 44 310 52 310 66V150H254Z" fill="#9A3F1A" fillOpacity="0.82" />
        <path d="M276 34V18M276 18L290 23L276 28" stroke="#9A3F1A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M270 150V124C270 117.373 275.373 112 282 112C288.627 112 294 117.373 294 124V150H270Z" fill="#FFEADF" fillOpacity="0.9" />
        <path d="M316 150V88H348V150H316Z" fill="#B45A2E" fillOpacity="0.68" />
        <path d="M28 150C68 126 118 118 180 124C242 130 298 122 360 108V150H28Z" fill="#8C3311" fillOpacity="0.12" />
      </svg>

      <div className="relative z-10 max-w-2xl">
        <h1 className="text-2xl font-bold tracking-tight text-[#111827] sm:text-[28px]">
          {firstName ? t('heroWelcomeNamed', { name: firstName }) : t('heroWelcomeGuest')}
        </h1>
        <p className="mt-1.5 text-sm text-[#4B5563] sm:text-[15px]">
          {t('heroSubtitle')}
        </p>
      </div>

      {/* Embedded White Search Bar */}
      <form
        onSubmit={handleSubmit}
        role="search"
        className="relative z-10 mt-5 flex flex-col gap-2 rounded-2xl border border-black/5 bg-white p-2 shadow-sm sm:flex-row sm:items-center sm:gap-0"
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5 px-3">
          <Search className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
          <input
            type="search"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder={t('searchKeywordPlaceholder')}
            aria-label={t('searchKeywordPlaceholder')}
            enterKeyHint="search"
            className="h-11 w-full min-w-0 bg-transparent text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none sm:text-[15px]"
          />
        </div>

        <div className="hidden h-7 w-px bg-gray-200 sm:block" aria-hidden="true" />

        <div className="flex items-center gap-2 sm:min-w-[200px] sm:flex-[0.65]">
          <div className="flex min-w-0 flex-1 items-center gap-2.5 px-3">
            <MapPin className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder={t('searchCityPlaceholder')}
              aria-label={t('searchCityPlaceholder')}
              enterKeyHint="search"
              className="h-11 w-full min-w-0 bg-transparent text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none sm:text-[15px]"
            />
          </div>

          <button
            type="submit"
            className="inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#C2410C] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#9A3412] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal cursor-pointer sm:px-5"
            aria-label={t('searchJobsCta')}
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">{t('searchJobsCta')}</span>
          </button>
        </div>
      </form>
    </section>
  );
}
