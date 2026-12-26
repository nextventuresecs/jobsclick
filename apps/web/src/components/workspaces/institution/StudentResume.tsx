'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { InstitutionStudentResume } from '@indian-job-portal/validation';

export function StudentResume({ studentId }: { studentId: string }) {
  const t = useTranslations('InstitutionStudentWorkspace');
  const [resume, setResume] = useState<InstitutionStudentResume | 'unavailable' | null>(null);
  useEffect(() => {
    const request = new AbortController();
    void fetch(`/api/bff/profiles/institution/students/${encodeURIComponent(studentId)}/resume`,
      { cache: 'no-store', signal: request.signal }).then(async (response) => {
      if (!response.ok) throw new Error('INSTITUTION_STUDENT_RESUME_UNAVAILABLE');
      const data: InstitutionStudentResume = await response.json();
      if (!request.signal.aborted) setResume(data);
    }).catch(() => {
      if (!request.signal.aborted) setResume('unavailable');
    });
    return () => request.abort();
  }, [studentId]);

  if (resume === null) return <p role="status">{t('loading')}</p>;
  if (resume === 'unavailable') return <p role="alert">{t('unavailable')}</p>;
  return <section className="space-y-2" aria-label={t('resume')}>
    <h3 className="font-semibold">{resume.name ?? t('resume')}</h3>
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
      <dt>{t('qualification')}</dt><dd>{resume.qualification ?? t('missing')}</dd>
      <dt>{t('city')}</dt><dd>{resume.city ?? t('missing')}</dd>
      <dt>{t('skills')}</dt><dd>{resume.skills.join(', ') || t('missing')}</dd>
      <dt>{t('experience')}</dt><dd>{resume.experienceYears ?? t('missing')}</dd>
    </dl>
  </section>;
}
