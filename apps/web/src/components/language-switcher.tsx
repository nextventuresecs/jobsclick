'use client';

import React, { useTransition } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useLocale } from 'next-intl';
import { Globe } from 'lucide-react';

export function LanguageSwitcher({ className = '' }: { className?: string }) {
  const router = useRouter();
  const pathname = usePathname() || '/';
  const currentLocale = useLocale();
  const [isPending, startTransition] = useTransition();
  const control =
    'inline-flex min-h-12 min-w-12 items-center justify-center rounded-lg px-3 text-sm font-semibold cursor-pointer motion-safe:transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-charcoal-dark focus-visible:ring-offset-1 disabled:cursor-wait disabled:opacity-60';

  const handleLanguageChange = (newLocale: string) => {
    document.cookie = `NEXT_LOCALE=${newLocale}; path=/; max-age=31536000; SameSite=Lax`;
    startTransition(() => {
      if (newLocale === 'hi') {
        if (!pathname.startsWith('/hi')) {
          const target = pathname === '/' ? '/hi' : `/hi${pathname}`;
          router.push(target);
          return;
        }
      } else if (newLocale === 'en') {
        if (pathname.startsWith('/hi')) {
          const target = pathname.replace(/^\/hi(?:\/|$)/, '/') || '/';
          router.push(target);
          return;
        }
      }
      router.refresh();
    });
  };

  return (
    <div
      className={`inline-flex items-center gap-1 rounded-xl border border-gray-light bg-gray-soft p-1 font-medium ${className}`}
    >
      <Globe aria-hidden="true" className="ml-2 mr-0.5 hidden h-4 w-4 shrink-0 text-gray-muted sm:block" />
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
