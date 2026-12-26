'use client';

import React, { useTransition } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Languages } from 'lucide-react';

export function LanguageSwitcher({ className = '' }: { className?: string }) {
  const router = useRouter();
  const pathname = usePathname() || '/';
  const currentLocale = useLocale();
  const nav = useTranslations('Navigation');
  const [isPending, startTransition] = useTransition();

  const nextLocale: 'en' | 'hi' = currentLocale === 'hi' ? 'en' : 'hi';

  const handleToggleLocale = () => {
    const basePath = pathname.replace(/^\/hi(?=\/|$)/, '') || '/';
    const target = nextLocale === 'hi' ? `/hi${basePath === '/' ? '' : basePath}` : basePath;
    const { search, hash } = window.location;
    document.cookie = `NEXT_LOCALE=${nextLocale}; path=/; max-age=31536000; SameSite=Lax`;
    startTransition(() => {
      if (target === pathname) router.refresh();
      else {
        router.push(target + search + hash);
        router.refresh();
      }
    });
  };

  return (
    <button
      type="button"
      disabled={isPending}
      onClick={handleToggleLocale}
      aria-label={nav('switchLanguageAria')}
      lang={nextLocale}
      className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-2 sm:px-2.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-100 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal disabled:cursor-wait disabled:opacity-60 ${className}`}
    >
      <Languages className="h-4 w-4 shrink-0 text-gray-500" aria-hidden="true" />
      <span>{nav('switchLanguageLabel')}</span>
    </button>
  );
}
