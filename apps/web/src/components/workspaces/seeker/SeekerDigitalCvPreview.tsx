'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Button, JobsClickLogo } from '@indian-job-portal/ui';
import type { SeekerProfileData } from '../../../data/sampleWorkspaces';
import { ShieldCheck, GraduationCap, Printer, Download } from 'lucide-react';

interface SeekerDigitalCvPreviewProps {
  readonly profile: SeekerProfileData;
  readonly onPrint: () => void;
  readonly onDownloadPdf?: () => void;
  readonly isDownloadingPdf?: boolean;
}

export function SeekerDigitalCvPreview({
  profile,
  onPrint,
  onDownloadPdf,
  isDownloadingPdf,
}: SeekerDigitalCvPreviewProps) {
  const t = useTranslations('SeekerWorkspace');

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between bg-white p-4 rounded-xl border border-gray-200 shadow-2xs">
        <div>
          <h2 className="text-sm font-bold text-gray-900">{t('cvHeading')}</h2>
          <p className="text-xs text-gray-500">
            {t('statPrivacyStatusDesc')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onDownloadPdf && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isDownloadingPdf}
              onClick={onDownloadPdf}
              className="inline-flex items-center gap-1.5"
            >
              <Download className="w-4 h-4 text-gray-600" />
              <span>{isDownloadingPdf ? '...' : t('downloadPdf')}</span>
            </Button>
          )}
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={onPrint}
            className="inline-flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" />
            <span>{t('printResume')}</span>
          </Button>
        </div>
      </div>

      {/* Printable CV sheet */}
      <div
        id="candidate-cv-sheet"
        className="bg-white p-8 sm:p-12 rounded-2xl border border-gray-300 shadow-lg max-w-4xl mx-auto space-y-6 print:border-none print:shadow-none print:p-0"
      >
        {/* CV Header */}
        <div className="flex items-start justify-between border-b-2 border-orange-500 pb-6">
          <div>
            <JobsClickLogo variant="full" size="md" />
            <h2 className="text-2xl font-bold text-gray-900 mt-4">{profile.name}</h2>
            <p className="text-sm font-semibold text-gray-600 mt-0.5">
              {[profile.qualification, profile.city, profile.state].filter(Boolean).join(' • ')}
            </p>
            {profile.enrolledViaInstitution && (
              <p className="text-xs text-teal-700 font-medium mt-1 flex items-center gap-1">
                <GraduationCap className="w-3.5 h-3.5" />
                <span>{t('enrolledVia')} {profile.enrolledViaInstitution}</span>
              </p>
            )}
          </div>
          <div className="text-right">
            {profile.isVerified || profile.aadhaarVerified ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>{t('verifiedCandidate')}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1 rounded-full">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1 rounded-full">
                <span>{t('unverified')}</span>
              </span>
              </span>
            )}

          </div>
        </div>

        {/* Privacy notice banner */}
        <div className="p-3 bg-gray-50 border border-gray-200 rounded-lg text-xs text-gray-600 flex items-center justify-between">
          <span className="font-semibold text-gray-800">
            {t('hardInvariant1Notice')}:
          </span>
          <span>{t('statPrivacyStatusDesc')}</span>
        </div>

        {profile.bio && <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-orange-600 mb-2">
            {t('secBio')}
          </h3>
          <p className="text-sm text-gray-700 leading-relaxed">{profile.bio}</p>
        </div>}

        {/* Qualifications */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-gray-100">
          {(profile.qualification || profile.institution || profile.graduationYear) && <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-orange-600 mb-2">
              {t('secEducation')}
            </h3>
            <p className="font-bold text-gray-900 text-sm">{profile.qualification}</p>
            <p className="text-xs text-gray-600 mt-0.5">{profile.institution}</p>
            {profile.graduationYear && <p className="text-xs text-gray-500 mt-0.5">{t('labelPassingYear')}: {profile.graduationYear}</p>}
          </div>}

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-orange-600 mb-2">
              {t('experienceHeading')}
            </h3>
            <p className="font-bold text-gray-900 text-sm">
              {t('labelExpYears')}: {profile.experienceYears ?? 0}
            </p>
            <p className="text-xs text-gray-600 mt-0.5">{t('labelCurrentRole')}: {profile.currentRole || t('roleFresher')}</p>
            <p className="text-xs text-gray-500 mt-0.5">
              {t('labelRelocate')}: {profile.willingToRelocate ? t('yes') : t('no')}
            </p>
          </div>
        </div>

        {/* Skills */}
        {(profile.skills.length > 0 || profile.languages.length > 0) && <div className="pt-4 border-t border-gray-100">
          <h3 className="text-xs font-bold uppercase tracking-wider text-orange-600 mb-2">
            {t('secSkills')}
          </h3>
          <div className="flex flex-wrap gap-2">
            {[...profile.skills, ...profile.languages].map((s, idx) => (
              <span
                key={idx}
                className="px-3 py-1 bg-gray-100 text-gray-800 text-xs font-semibold rounded-md border border-gray-200"
              >
                {s}
              </span>
            ))}
          </div>
        </div>}
      </div>
    </div>
  );
}
