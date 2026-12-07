'use client';

import React, { type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Navbar } from '../../components/layout/Navbar';
import { Footer } from '../../components/layout/Footer';

export default function WorkspaceLayout({ children }: { readonly children: ReactNode }) {
  const t = useTranslations('Navigation');

  return (
    <div className="flex min-h-dvh flex-col bg-gray-soft">
      <a
        href="#workspace-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2 focus:z-50 focus:flex focus:min-h-11 focus:items-center focus:rounded-lg focus:bg-white focus:px-4 focus:text-sm focus:font-semibold focus:text-charcoal-dark focus:outline focus:outline-2"
      >
        {t('skipToWorkspace')}
      </a>
      <Navbar workspace />
      <main id="workspace-main" tabIndex={-1} className="flex-1">
        {children}
      </main>
      <Footer compact />
    </div>
  );
}
