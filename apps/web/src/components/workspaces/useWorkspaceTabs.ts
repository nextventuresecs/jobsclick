'use client';

import { useCallback, useEffect, useState } from 'react';

// Only restore destinations declared by this role. Never put form data in history.
export function useWorkspaceTabs<T extends string>(tabs: readonly [T, ...T[]]) {
  const [active, select] = useState<T>(tabs[0]);
  const [section, setSection] = useState<string | null>(null);
  useEffect(() => {
    const restore = () => {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get('tab');
      select(tabs.find(item => item === tab) ?? tabs[0]);
      setSection(params.get('section'));
    };
    restore();
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, [tabs]);

  const navigate = useCallback((tab: T, nextSection?: string) => {
    const url = new URL(window.location.href);
    if (tab === tabs[0]) url.searchParams.delete('tab');
    else url.searchParams.set('tab', tab);
    if (nextSection) url.searchParams.set('section', nextSection);
    else url.searchParams.delete('section');
    if (url.href !== window.location.href) window.history.pushState(null, '', url);
    select(tab);
    setSection(nextSection ?? null);
    window.scrollTo(0, 0);
  }, [tabs]);
  return [active, navigate, section] as const;
}
