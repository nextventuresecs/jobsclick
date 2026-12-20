'use client';

import React, { useTransition } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useLocale } from 'next-intl';

export function LanguageSwitcher({ className = '' }: { className?: string }) {
  const router = useRouter();
  const pathname = usePathname() || '/';
  const currentLocale = useLocale();
  const [isPending, startTransition] = useTransition();
  const control =
    'inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-1.5 text-sm font-semibold cursor-pointer motion-safe:transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-charcoal-dark focus-visible:ring-offset-1 disabled:cursor-wait disabled:opacity-60';

  const handleLanguageChange = (newLocale: 'en' | 'hi') => {
    const basePath = pathname.replace(/^\/hi(?=\/|$)/, '') || '/';
    const target = newLocale === 'hi' ? `/hi${basePath === '/' ? '' : basePath}` : basePath;
    const { search, hash } = window.location;
    document.cookie = `NEXT_LOCALE=${newLocale}; path=/; max-age=31536000; SameSite=Lax`;
    startTransition(() => {
      if (target === pathname) router.refresh();
      else {
        router.push(target + search + hash);
        router.refresh();
      }
    });
  };

  return (
    <div
      className={`inline-flex items-center rounded-xl border border-gray-light bg-gray-soft p-0.5 font-medium ${className}`}
    >
      <button
        type="button"
        disabled={isPending}
        onClick={() => handleLanguageChange('en')}
        className={`${control} ${
          currentLocale === 'en'
            ? 'bg-brand-orange text-white shadow-xs'
            : 'text-gray-text hover:bg-white/70 hover:text-charcoal-dark'
        }`}
        aria-label="Switch to English"
        aria-pressed={currentLocale === 'en'}
        lang="en"
      >
        EN
      </button>
      <button
        type="button"
        disabled={isPending}
        onClick={() => handleLanguageChange('hi')}
        className={`${control} ${
          currentLocale === 'hi'
            ? 'bg-brand-orange text-white shadow-xs'
            : 'text-gray-text hover:bg-white/70 hover:text-charcoal-dark'
        }`}
        aria-label="हिंदी भाषा चुनें"
        aria-pressed={currentLocale === 'hi'}
        lang="hi"
      >
        हिन्दी
      </button>
    </div>
  );
}
