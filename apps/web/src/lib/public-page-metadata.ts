import type { Metadata } from 'next';
import { getLocale } from 'next-intl/server';

export async function publicPageMetadata(path: string, title: string, description?: string): Promise<Metadata> {
  const hindiPath = '/hi' + path;
  const canonical = (await getLocale()) === 'hi' ? hindiPath : path;
  return {
    title,
    description,
    alternates: { canonical, languages: { en: path, hi: hindiPath, 'x-default': path } },
    openGraph: { title, description, url: canonical },
  };
}
