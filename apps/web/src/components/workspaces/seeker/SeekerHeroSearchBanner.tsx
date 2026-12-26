'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { MapPin, Search } from 'lucide-react';
import { HeroSkylineArt } from '../../common/HeroSkylineArt';
import { extractGreetingName } from '../../../lib/display-identity';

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
  const [editedCity, setCity] = useState<string>();
  const city = editedCity ?? defaultCity;

  const greetingName = extractGreetingName(fullName);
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
    <section className="relative overflow-hidden rounded-2xl border border-[#F5DCC5] bg-gradient-to-r from-[#FFF5EC] via-[#FFEADB] to-[#FFDCC0] p-5 sm:px-7 sm:py-7">
      {/* Decorative Indian Skyline & Heritage Fort Illustration */}
      <HeroSkylineArt />

      <div className="relative z-10 max-w-xl">
        <h1 className="text-xl break-words font-bold tracking-tight text-[#111827] sm:text-2xl lg:text-[26px]">
          {greetingName ? t('heroWelcomeNamed', { name: greetingName }) : t('heroWelcomeGuest')}
        </h1>
        <p className="mt-1 text-sm text-[#6B4A34] sm:text-[15px]">
          {t('heroSubtitle')}
        </p>
      </div>

      {/* Embedded White Search Bar */}
      <form
        onSubmit={handleSubmit}
        role="search"
        className="relative z-10 mt-5 flex flex-col gap-1 rounded-2xl border border-white/80 bg-white p-1.5 shadow-[0_6px_24px_-8px_rgba(124,45,18,0.16)] transition-shadow focus-within:shadow-[0_6px_28px_-6px_rgba(194,65,12,0.22)] focus-within:ring-2 focus-within:ring-[#C2410C]/20 sm:flex-row sm:items-center sm:gap-0 lg:max-w-[74%]"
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
            className="h-11 w-full min-w-0 bg-transparent text-sm text-gray-900 placeholder:text-gray-500 focus:outline-none sm:text-[15px]"
          />
        </div>

        <div className="mx-3 h-px bg-gray-200 sm:mx-0 sm:h-7 sm:w-px" aria-hidden="true" />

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
              className="h-11 w-full min-w-0 bg-transparent text-sm text-gray-900 placeholder:text-gray-500 focus:outline-none sm:text-[15px]"
            />
          </div>

          <button
            type="submit"
            className="inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#C2410C] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#9A3412] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal cursor-pointer sm:px-5"
            aria-label={t('searchJobsCta')}
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">{t('searchJobsCta')}</span>
          </button>
        </div>
      </form>
    </section>
  );
}
