'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';

interface MemberRoster {
  institution_id: string;
  institution_name: string;
  students: { id: string; name: string; status: string }[];
}

export default function InstitutionMembershipsPage() {
  const t = useTranslations('InstitutionStaff');
  const localePrefix = useLocale() === 'hi' ? '/hi' : '';
  const [result, setResult] = useState<MemberRoster[] | 'signin' | 'error' | null>(null);

  useEffect(() => {
    const request = new AbortController();
    fetch('/api/bff/auth/institution/member-rosters', {
      cache: 'no-store',
      signal: request.signal,
    })
      .then(async (response) => {
        if (response.status === 401) return 'signin' as const;
        if (!response.ok) return 'error' as const;
        return (await response.json()) as MemberRoster[];
      })
      .then((data) => {
        if (!request.signal.aborted) setResult(data);
      })
      .catch(() => {
        if (!request.signal.aborted) setResult('error');
      });
    return () => request.abort();
  }, []);

  return (
    <main className="mx-auto my-10 max-w-3xl space-y-5 px-5">
      <h1 className="text-2xl font-semibold text-charcoal-dark">{t('memberships')}</h1>
      {result === null && <p role="status">{t('loading')}</p>}
      {result === 'signin' && (
        <Link href={`${localePrefix}/workspace`} className="underline">
          {t('signIn')}
        </Link>
      )}
      {result === 'error' && <p role="alert">{t('error')}</p>}
      {Array.isArray(result) &&
        (result.length === 0 ? (
          <p>{t('none')}</p>
        ) : (
          result.map((roster) => (
            <section
              key={roster.institution_id}
              className="space-y-3 rounded-2xl border border-surface-border bg-white p-5 shadow-card"
            >
              <h2 className="font-semibold text-charcoal-dark">{roster.institution_name}</h2>
              {roster.students.length ? (
                <ul className="divide-y divide-gray-100">
                  {roster.students.map((student) => (
                    <li key={student.id} className="flex justify-between gap-4 py-2 text-sm">
                      <span>{student.name}</span>
                      <span className="text-gray-muted">{t('status', { status: student.status })}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-gray-muted">{t('empty')}</p>
              )}
            </section>
          ))
        ))}
    </main>
  );
}
