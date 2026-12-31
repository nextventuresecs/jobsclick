import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import {
  Briefcase,
  CheckCircle2,
  GraduationCap,
  Lock,
  MapPin,
  MessageSquare,
} from 'lucide-react';
import {
  calculateRoleDuration,
  calculateTotalExperience,
  formatDurationWithTranslator,
  publicSeekerPortfolioSchema,
  scrubPublicText,
  type PublicSeekerPortfolio,
} from '@indian-job-portal/validation';
import { getServerFeatureFlags } from '../../../lib/feature-flags';
import { ProfileCover } from '../../../components/workspaces/seeker/ProfileCover';
import { FeaturedProjectsSection } from '../../../components/workspaces/seeker/FeaturedProjectsSection';
import { SocialPostsSection } from '../../../components/workspaces/seeker/SocialPostsSection';
import { SocialLinksStrip } from '../../../components/workspaces/seeker/SocialLinksEditor';
import { ShareProfileDropdown } from '../../../components/workspaces/seeker/ShareProfileDropdown';
import { EntityLogoPlaceholder } from '../../../components/workspaces/seeker/PremiumFieldControls';
import {
  EMPTY_PROFILE_EXTRAS,
  type SeekerProfileExtras,
} from '../../../components/workspaces/seeker/profileExtras';

export const dynamic = 'force-dynamic';

async function loadPublicPortfolio(handle: string): Promise<PublicSeekerPortfolio | null> {
  const flags = getServerFeatureFlags();
  if (!flags.publicPortfolio) {
    return null;
  }

  const apiBase =
    process.env['API_URL'] || process.env['NEXT_PUBLIC_API_URL'] || 'http://localhost:3001';

  try {
    const res = await fetch(`${apiBase}/profiles/public/p/${encodeURIComponent(handle)}`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const raw = await res.json();
    // Enforce strict server-side allow-list DTO — strips any unexpected fields
    const parsed = publicSeekerPortfolioSchema.safeParse(raw);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ handle: string }>;
}): Promise<Metadata> {
  const { handle } = await params;
  const profile = await loadPublicPortfolio(handle);
  if (!profile) {
    return {
      title: 'Profile not found | JobsClick',
      robots: { index: false, follow: false },
    };
  }

  const title = `${scrubPublicText(profile.fullName)} — JobsClick`;
  const description = profile.headline
    ? scrubPublicText(profile.headline)
    : `${scrubPublicText(profile.fullName)} on JobsClick`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: [`/api/og/p/${encodeURIComponent(profile.handle)}`],
    },
    robots: profile.indexable
      ? { index: true, follow: true }
      : { index: false, follow: false },
  };
}

export default async function PublicPortfolioPage({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const { handle } = await params;
  const profile = await loadPublicPortfolio(handle);
  if (!profile) {
    notFound();
  }

  const t = await getTranslations('SeekerWorkspace');

  const safeName = scrubPublicText(profile.fullName);
  const safeHeadline = profile.headline ? scrubPublicText(profile.headline) : null;
  const safeBio = profile.bio ? scrubPublicText(profile.bio) : null;
  const location = [profile.city, profile.state]
    .filter(Boolean)
    .map((part) => scrubPublicText(String(part)))
    .join(', ');
  const initial = (safeName.trim().charAt(0) || 'U').toUpperCase();

  const availabilityLabel =
    profile.availability === 'freelance'
      ? t('v2AvailFreelance')
      : profile.availability === 'not_looking'
        ? t('v2AvailNotLooking')
        : t('v2AvailOpen');

  const workModeLabels: Record<string, string> = {
    onsite: t('workModeOnsite'),
    hybrid: t('workModeHybrid'),
    remote: t('workModeRemote'),
  };
  const empTypeLabels: Record<string, string> = {
    full_time: t('empFullTime'),
    part_time: t('empPartTime'),
    contract: t('empContract'),
    internship: t('empInternship'),
    apprenticeship: t('empApprenticeship'),
    freelance: t('empFreelance'),
  };
  const noticeLabels: Record<string, string> = {
    immediate: t('noticeImmediate'),
    '15_days': t('notice15Days'),
    '30_days': t('notice30Days'),
    '60_days': t('notice60Days'),
    serving: t('noticeServing'),
  };

  const socialExtras: SeekerProfileExtras = {
    ...EMPTY_PROFILE_EXTRAS,
    headline: safeHeadline ?? '',
    linkedinUrl: profile.socialLinks?.linkedin ?? '',
    githubUrl: profile.socialLinks?.github ?? '',
    portfolioUrl: profile.socialLinks?.portfolio ?? '',
    twitterUrl: profile.socialLinks?.x ?? '',
    instagramUrl: profile.socialLinks?.instagram ?? '',
  };

  const canonicalBase =
    process.env['NEXT_PUBLIC_SITE_URL'] || 'https://jobsclick.in';
  const shareUrl = `${canonicalBase.replace(/\/$/, '')}/p/${encodeURIComponent(profile.handle)}`;

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      {/* Hero Portfolio Card */}
      <article className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-card">
        <ProfileCover url={profile.coverUrl} />

        <div className="px-5 pb-7 pt-4 sm:px-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex min-w-0 items-start gap-4 sm:gap-5">
              <div className="-mt-14 grid size-24 shrink-0 place-items-center overflow-hidden rounded-full border-4 border-white bg-gradient-to-br from-orange-50 to-orange-100 shadow-md ring-1 ring-slate-900/5 sm:-mt-16 sm:size-28">
                {profile.photoUrl ? (
                  <img
                    src={profile.photoUrl}
                    alt={safeName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="text-3xl font-bold tracking-tight text-[#C2410C]">
                    {initial}
                  </span>
                )}
              </div>

              <div className="min-w-0 space-y-1.5 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="break-words text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                    {safeName}
                  </h1>
                  {profile.isSystemVerified && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                      <span>{t('verified')}</span>
                    </span>
                  )}
                </div>

                {safeHeadline && (
                  <p className="text-base font-medium text-slate-600">{safeHeadline}</p>
                )}

                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-1 text-xs text-slate-600">
                  {location && (
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      <span>{location}</span>
                    </span>
                  )}
                  <span className="inline-flex min-h-7 items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 font-semibold text-slate-800">
                    <span
                      aria-hidden="true"
                      className={`h-2 w-2 rounded-full ${
                        profile.availability === 'open'
                          ? 'bg-emerald-600'
                          : profile.availability === 'freelance'
                            ? 'bg-[#C2410C]'
                            : 'bg-slate-400'
                      }`}
                    />
                    <span>{availabilityLabel}</span>
                  </span>
                  {profile.publicSections.institutionBadge && profile.institutionBadge && (
                    <span className="inline-flex rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800">
                      {scrubPublicText(profile.institutionBadge)}
                    </span>
                  )}
                </div>

                {profile.publicSections.social && (
                  <div className="pt-1.5">
                    <SocialLinksStrip extras={socialExtras} compact />
                  </div>
                )}
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Link
                href="/workspace?tab=messages"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#C2410C] px-4 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#9A3412]"
              >
                <MessageSquare className="h-4 w-4" aria-hidden="true" />
                <span>{t('publicMessageViaPlatform')}</span>
              </Link>
              <ShareProfileDropdown
                profileName={safeName}
                profileTitle={safeHeadline ?? undefined}
                shareUrl={shareUrl}
              />
            </div>
          </div>

          {(profile.workMode || profile.employmentType || profile.noticePeriod) && (
            <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4 text-xs font-medium text-slate-700">
              {profile.employmentType && empTypeLabels[profile.employmentType] && (
                <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1">
                  {empTypeLabels[profile.employmentType]}
                </span>
              )}
              {profile.workMode && workModeLabels[profile.workMode] && (
                <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1">
                  {workModeLabels[profile.workMode]}
                </span>
              )}
              {profile.noticePeriod && noticeLabels[profile.noticePeriod] && (
                <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1">
                  {noticeLabels[profile.noticePeriod]}
                </span>
              )}
            </div>
          )}
        </div>
      </article>

      {/* About */}
      {safeBio && (
        <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-card sm:p-7">
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">
            {t('publicAboutHeading')}
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-700">{safeBio}</p>
        </section>
      )}

      {/* Featured Projects (gated strictly on publicSections.projects) */}
      {profile.publicSections.projects && profile.portfolioItems.length > 0 && (
        <FeaturedProjectsSection
          items={profile.portfolioItems}
          handle={profile.handle}
        />
      )}

      {/* Embedded Best Work Social Posts */}
      {profile.publicSections.social && profile.socialPosts.length > 0 && (
        <SocialPostsSection posts={profile.socialPosts} />
      )}

      {/* Experience */}
      {profile.publicSections.experience && profile.experiences.length > 0 && (() => {
        const durationFmt = {
          year: (count: number) => t('durationYears', { count }),
          month: (count: number) => t('durationMonths', { count }),
        };
        const totalExpText = formatDurationWithTranslator(
          calculateTotalExperience(profile.experiences),
          durationFmt,
        );
        return (
        <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-card sm:p-7 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold tracking-tight text-slate-900">
              {t('experiencesSectionTitle')}
            </h2>
            {totalExpText && (
              <span className="text-xs font-medium tabular-nums text-slate-500">
                {t('experienceTotalSuffix', { duration: totalExpText })}
              </span>
            )}
          </div>
          <ol className="space-y-4 border-l-2 border-slate-200/80 pl-5">
            {profile.experiences.map((exp, idx) => (
              <li key={exp.id || idx} className="relative flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className="absolute -left-[27px] top-2 size-2.5 rounded-full bg-[#C2410C] ring-4 ring-white"
                />
                <EntityLogoPlaceholder
                  kind="company"
                  name={exp.company}
                  logoUrl={exp.logoUrl}
                  size="sm"
                />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <h3 className="text-sm font-semibold text-slate-900">
                    {scrubPublicText(exp.role)}
                  </h3>
                  <p className="text-xs font-medium text-slate-600">
                    {[exp.company, exp.location]
                      .filter(Boolean)
                      .map((part) => scrubPublicText(String(part)))
                      .join(' · ')}
                  </p>
                  {(exp.startDate || exp.endDate || exp.isCurrent) && (() => {
                    const dateRange = [
                      exp.startDate,
                      exp.isCurrent ? t('presentLabel') : exp.endDate,
                    ]
                      .filter(Boolean)
                      .join(' – ');
                    const roleDuration = formatDurationWithTranslator(
                      calculateRoleDuration(exp),
                      durationFmt,
                    );
                    return (
                      <p className="text-xs tabular-nums text-slate-500">
                        {[dateRange, roleDuration].filter(Boolean).join(' · ')}
                      </p>
                    );
                  })()}
                  {exp.description && (
                    <p className="pt-1 text-xs leading-relaxed text-slate-700">
                      {scrubPublicText(exp.description)}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>
        );
      })()}

      {/* Skills */}
      {profile.publicSections.skills && profile.skills.length > 0 && (
        <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-card sm:p-7 space-y-3">
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t('secSkills')}</h2>
          <div className="flex flex-wrap gap-2">
            {profile.skills.map((skill) => (
              <span
                key={skill}
                className="rounded-xl border border-slate-200/90 bg-slate-50/80 px-3.5 py-1.5 text-xs font-semibold text-slate-800"
              >
                {scrubPublicText(skill)}
              </span>
            ))}
          </div>
        </section>
      )}

      {/* Certifications & Education */}
      {((profile.publicSections.certifications && profile.certifications.length > 0) ||
        (profile.publicSections.education && profile.educations.length > 0)) && (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {profile.publicSections.certifications && profile.certifications.length > 0 && (
            <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-card sm:p-7 space-y-4">
              <h2 className="text-lg font-semibold tracking-tight text-slate-900">
                {t('certificationsSectionTitle')}
              </h2>
              <ul className="space-y-3">
                {profile.certifications.map((cert, idx) => (
                  <li key={cert.id || idx} className="flex items-start gap-3">
                    <EntityLogoPlaceholder
                      kind="certification"
                      name={cert.issuer}
                      logoUrl={cert.logoUrl}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">
                        {scrubPublicText(cert.title)}
                      </p>
                      <p className="text-xs tabular-nums text-slate-600">
                        {[scrubPublicText(cert.issuer), cert.issueYear].filter(Boolean).join(' · ')}
                      </p>
                      {cert.description && (
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          {scrubPublicText(cert.description)}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {profile.publicSections.education && profile.educations.length > 0 && (
            <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-card sm:p-7 space-y-4">
              <h2 className="text-lg font-semibold tracking-tight text-slate-900">
                {t('secEducation')}
              </h2>
              <ul className="space-y-3">
                {profile.educations.map((edu, idx) => (
                  <li key={edu.id || idx} className="flex items-start gap-3">
                    <EntityLogoPlaceholder
                      kind="institution"
                      name={edu.institution}
                      logoUrl={edu.logoUrl}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">
                        {scrubPublicText(edu.qualification)}
                      </p>
                      <p className="text-xs tabular-nums text-slate-600">
                        {[scrubPublicText(edu.institution), edu.passingYear]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                      {edu.description && (
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          {scrubPublicText(edu.description)}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {/* Privacy Shield Footer */}
      <footer className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-950">
        <span className="inline-flex items-center gap-2 font-medium">
          <Lock className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
          <span>{t('publicContactShieldNote')}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800">
          <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
          <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
          <span>JobsClick</span>
        </span>
      </footer>
    </main>
  );
}
