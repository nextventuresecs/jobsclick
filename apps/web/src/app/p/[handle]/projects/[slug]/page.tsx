import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import {
  ArrowLeft,
  ArrowUpRight,
  Calendar,
  Code2,
  Lock,
  PlayCircle,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  isSafePublicUrl,
  portfolioItemSchema,
  scrubPublicText,
  type PortfolioItem,
  type ProjectType,
} from '@indian-job-portal/validation';
import { getServerFeatureFlags } from '../../../../../lib/feature-flags';

export const dynamic = 'force-dynamic';

const SESSION_COOKIE_NAMES = ['jc_access_token', 'access_token', 'session_token'] as const;

const PROJECT_TYPE_LABEL_KEYS: Record<ProjectType, string> = {
  personal: 'projectTypePersonal',
  work: 'projectTypeWork',
  college: 'projectTypeCollege',
  freelance: 'projectTypeFreelance',
  open_source: 'projectTypeOpenSource',
};

async function loadProjectCaseStudy(
  handle: string,
  slug: string,
  authToken?: string,
): Promise<PortfolioItem | null> {
  const flags = getServerFeatureFlags();
  if (!flags.publicPortfolio) return null;

  const apiBase =
    process.env['API_URL'] || process.env['NEXT_PUBLIC_API_URL'] || 'http://localhost:3001';

  try {
    const res = await fetch(
      `${apiBase}/profiles/public/p/${encodeURIComponent(handle)}/projects/${encodeURIComponent(slug)}`,
      {
        cache: 'no-store',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      },
    );
    if (!res.ok) return null;
    const raw = await res.json();
    const parsed = portfolioItemSchema.safeParse(raw);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/**
 * Strictly public-only metadata (NEVER passes auth token so employers_only / only_me
 * titles, summaries, or cover images can never leak into OG tags or search snippets).
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ handle: string; slug: string }>;
}): Promise<Metadata> {
  const { handle, slug } = await params;
  const project = await loadProjectCaseStudy(handle, slug);
  if (!project || project.visibility !== 'public') {
    return {
      title: 'Project not found | JobsClick',
      robots: { index: false, follow: false },
    };
  }

  const title = `${scrubPublicText(project.title)} — JobsClick`;
  const description = project.summary
    ? scrubPublicText(project.summary)
    : `${scrubPublicText(project.title)} case study on JobsClick`;

  const ogImages = project.coverPath
    ? [
        `/api/profiles/p/${encodeURIComponent(handle)}/projects/${encodeURIComponent(slug)}/media/cover`,
      ]
    : undefined;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      ...(ogImages ? { images: ogImages } : {}),
    },
  };
}

export default async function ProjectCaseStudyPage({
  params,
}: {
  params: Promise<{ handle: string; slug: string }>;
}) {
  const { handle, slug } = await params;
  const cookieStore = await cookies();
  let authToken: string | undefined;
  for (const name of SESSION_COOKIE_NAMES) {
    const val = cookieStore.get(name)?.value;
    if (val) {
      authToken = val;
      break;
    }
  }

  const project = await loadProjectCaseStudy(handle, slug, authToken);
  if (!project) {
    notFound();
  }

  const t = await getTranslations('SeekerWorkspace');
  const cleanTitle = scrubPublicText(project.title);
  const cleanSummary = project.summary ? scrubPublicText(project.summary) : null;
  const cleanRole = project.role ? scrubPublicText(project.role) : null;
  const cleanProblem = project.problem ? scrubPublicText(project.problem) : null;
  const cleanContribution = project.contribution
    ? scrubPublicText(project.contribution)
    : project.description
      ? scrubPublicText(project.description)
      : null;
  const cleanOutcome = project.outcome ? scrubPublicText(project.outcome) : null;
  const typeLabel = t(PROJECT_TYPE_LABEL_KEYS[project.projectType] ?? 'projectTypePersonal');

  const liveUrl = isSafePublicUrl(project.liveUrl)
    ? project.liveUrl
    : isSafePublicUrl(project.externalUrl)
      ? project.externalUrl
      : null;
  const repoUrl = isSafePublicUrl(project.repoUrl) ? project.repoUrl : null;
  const videoUrl = isSafePublicUrl(project.videoUrl) ? project.videoUrl : null;

  const mediaBase = `/api/profiles/p/${encodeURIComponent(handle)}/projects/${encodeURIComponent(slug)}/media`;
  const coverUrl = project.coverPath ? `${mediaBase}/cover` : null;
  const galleryUrls = project.mediaUrls.map((_, idx) => `${mediaBase}/${idx}`);

  const dateRange = project.startDate
    ? `${project.startDate} – ${project.isOngoing ? t('projectCaseStudyOngoing') : project.endDate || ''}`
    : project.isOngoing
      ? t('projectCaseStudyOngoing')
      : null;

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <Link
        href={`/p/${encodeURIComponent(handle)}`}
        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition-colors hover:border-[#C2410C]/40 hover:text-[#C2410C]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>{t('projectCaseStudyBack')}</span>
      </Link>

      <article className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-card">
        {coverUrl ? (
          <div className="aspect-[16/9] w-full overflow-hidden border-b border-slate-100 bg-slate-100 md:aspect-[21/9]">
            <img
              src={coverUrl}
              alt={cleanTitle}
              className="h-full w-full object-cover"
            />
          </div>
        ) : (
          <div className="h-2 w-full bg-[#C2410C]" aria-hidden="true" />
        )}

        <div className="space-y-6 p-5 sm:p-8">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {project.isFeatured && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#C2410C] px-3 py-1 text-[11px] font-semibold text-white">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  <span>{t('projectFeaturedBadge')}</span>
                </span>
              )}
              <span className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-semibold text-slate-700">
                {typeLabel}
              </span>
              {dateRange && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium tabular-nums text-slate-500">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{dateRange}</span>
                </span>
              )}
              {project.teamMode && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {project.teamMode === 'solo' ? t('projectTeamSolo') : t('projectTeamTeam')}
                  </span>
                </span>
              )}
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {cleanTitle}
            </h1>

            {cleanSummary && (
              <p className="text-base leading-relaxed text-slate-600">{cleanSummary}</p>
            )}

            {cleanRole && (
              <p className="text-sm font-semibold text-slate-800">
                <span className="text-slate-500">{t('projectRoleLabel')}:</span> {cleanRole}
              </p>
            )}
          </div>

          {cleanOutcome && (
            <section className="rounded-2xl border border-orange-200 bg-orange-50/70 p-4 sm:p-5">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-[#9A3412]">
                {t('projectOutcomeLabel')}
              </h2>
              <p className="mt-1.5 text-sm font-medium leading-relaxed text-slate-900">
                {cleanOutcome}
              </p>
            </section>
          )}

          {(liveUrl || repoUrl || videoUrl) && (
            <div className="flex flex-wrap items-center gap-2">
              {liveUrl && (
                <a
                  href={liveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[#C2410C] px-5 text-xs font-semibold text-white hover:bg-[#9A3412]"
                >
                  <span>{t('projectLiveLink')}</span>
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </a>
              )}
              {repoUrl && (
                <a
                  href={repoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-5 text-xs font-semibold text-slate-800 hover:border-[#C2410C]/40 hover:text-[#C2410C]"
                >
                  <Code2 className="h-4 w-4" aria-hidden="true" />
                  <span>{t('projectCodeLink')}</span>
                </a>
              )}
              {videoUrl && (
                <a
                  href={videoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-5 text-xs font-semibold text-slate-800 hover:border-[#C2410C]/40 hover:text-[#C2410C]"
                >
                  <PlayCircle className="h-4 w-4" aria-hidden="true" />
                  <span>{t('projectVideoLink')}</span>
                </a>
              )}
            </div>
          )}

          {cleanProblem && (
            <section className="space-y-2 border-t border-slate-100 pt-5">
              <h2 className="text-lg font-semibold text-slate-900">{t('projectProblemLabel')}</h2>
              <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">
                {cleanProblem}
              </p>
            </section>
          )}

          {cleanContribution && (
            <section className="space-y-2 border-t border-slate-100 pt-5">
              <h2 className="text-lg font-semibold text-slate-900">
                {t('projectContributionLabel')}
              </h2>
              <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">
                {cleanContribution}
              </p>
            </section>
          )}

          {galleryUrls.length > 0 && (
            <section className="space-y-3 border-t border-slate-100 pt-5">
              <h2 className="text-lg font-semibold text-slate-900">
                {t('projectCaseStudyGallery')}
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {galleryUrls.map((url, idx) => (
                  <img
                    key={url}
                    src={url}
                    alt={`${cleanTitle} ${idx + 1}`}
                    loading="lazy"
                    className="aspect-[16/10] w-full rounded-2xl border border-slate-200 object-cover"
                  />
                ))}
              </div>
            </section>
          )}

          {project.skills.length > 0 && (
            <section className="space-y-2.5 border-t border-slate-100 pt-5">
              <h2 className="text-lg font-semibold text-slate-900">{t('secSkills')}</h2>
              <div className="flex flex-wrap gap-2">
                {project.skills.map((skill) => (
                  <span
                    key={skill}
                    className="rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-slate-800"
                  >
                    {scrubPublicText(skill)}
                  </span>
                ))}
              </div>
            </section>
          )}
        </div>
      </article>

      <footer className="flex items-center gap-2 rounded-2xl border border-emerald-200/80 bg-emerald-50/70 px-4 py-3 text-xs font-medium text-emerald-950">
        <Lock className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
        <span>{t('publicContactShieldNote')}</span>
      </footer>
    </main>
  );
}
