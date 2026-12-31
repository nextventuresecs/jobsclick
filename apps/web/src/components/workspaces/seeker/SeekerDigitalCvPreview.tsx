'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  RESUME_ACCENT_HEX,
  RESUME_MAX_PROJECTS,
  RESUME_SECTION_ORDER,
  type ResumeAccent,
  type ResumeLocale,
  type ResumePayload,
  type ResumeSectionKey,
  type ResumeTemplate,
} from '@indian-job-portal/validation';
import { Button } from '@indian-job-portal/ui';
import type { SeekerProfileData } from '../../../data/sampleWorkspaces';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Download,
  ExternalLink,
  Lock,
  Printer,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { SafeMarkdownText } from './SafeMarkdownText';
import {
  createResumeProCheckoutApi,
  downloadSeekerPdfApi,
  fetchResumeEntitlementApi,
  fetchSeekerResumeApi,
  openSeekerPdfForPrintApi,
  uploadSeekerMediaApi,
  type ResumeRequestOptions,
} from './seekerApi';

interface SeekerDigitalCvPreviewProps {
  readonly profile: SeekerProfileData;
  readonly onPrint?: () => void;
  readonly onDownloadPdf?: () => void;
  readonly isDownloadingPdf?: boolean;
  readonly initialResume?: ResumePayload;
}

const SECTION_LABEL_KEYS: Record<ResumeSectionKey, string> = {
  summary: 'resumeSectionSummary',
  skills: 'resumeSectionSkills',
  experience: 'resumeSectionExperience',
  projects: 'resumeSectionProjects',
  education: 'resumeSectionEducation',
  certifications: 'resumeSectionCertifications',
  languages: 'resumeSectionLanguages',
};

const TEMPLATE_OPTIONS: Array<{ id: ResumeTemplate; labelKey: string; pro: boolean }> = [
  { id: 'classic', labelKey: 'resumeTemplateClassic', pro: false },
  { id: 'modern', labelKey: 'resumeTemplateModern', pro: true },
  { id: 'minimal', labelKey: 'resumeTemplateMinimal', pro: true },
];

const ACCENT_OPTIONS: Array<{ id: ResumeAccent; pro: boolean }> = [
  { id: 'terracotta', pro: false },
  { id: 'navy', pro: true },
  { id: 'emerald', pro: true },
  { id: 'slate', pro: true },
  { id: 'plum', pro: true },
];

const PDF_HEADINGS: Record<
  ResumeLocale,
  Record<ResumeSectionKey, string> & {
    verified: string;
    present: string;
    fresher: string;
    phone: string;
    email: string;
    yearsExp: (n: number) => string;
  }
> = {
  en: {
    summary: 'Summary',
    skills: 'Skills',
    experience: 'Experience',
    projects: 'Projects',
    education: 'Education',
    certifications: 'Certifications',
    languages: 'Languages',
    verified: 'VERIFIED',
    present: 'Present',
    fresher: 'Fresher',
    phone: 'Phone',
    email: 'Email',
    yearsExp: (n) => (n === 1 ? '1 yr experience' : `${n} yrs experience`),
  },
  hi: {
    summary: 'सारांश',
    skills: 'कौशल',
    experience: 'कार्य अनुभव',
    projects: 'परियोजनाएँ',
    education: 'शिक्षा',
    certifications: 'प्रमाणपत्र',
    languages: 'भाषाएँ',
    verified: 'सत्यापित',
    present: 'वर्तमान',
    fresher: 'फ्रेशर',
    phone: 'फ़ोन',
    email: 'ईमेल',
    yearsExp: (n) => `${n} वर्ष का अनुभव`,
  },
};

export function SeekerDigitalCvPreview({
  profile,
  initialResume,
}: SeekerDigitalCvPreviewProps) {
  const t = useTranslations('SeekerWorkspace');
  const activeLocale = useLocale();
  const defaultLang: ResumeLocale = activeLocale === 'hi' ? 'hi' : 'en';
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedSections, setSelectedSections] = useState<ResumeSectionKey[]>(
    initialResume?.selectedSections ?? [...RESUME_SECTION_ORDER],
  );
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>(
    initialResume?.selectedProjectIds ?? [],
  );
  const [hasExplicitProjectSelection, setHasExplicitProjectSelection] = useState(
    Boolean(initialResume?.selectedProjectIds?.length),
  );
  const [lang, setLang] = useState<ResumeLocale>(initialResume?.locale ?? defaultLang);
  const [includePhone, setIncludePhone] = useState(initialResume?.includePhone ?? false);
  const [includeEmail, setIncludeEmail] = useState(initialResume?.includeEmail ?? false);
  const [template, setTemplate] = useState<ResumeTemplate>(initialResume?.style.template ?? 'classic');
  const [accent, setAccent] = useState<ResumeAccent>(initialResume?.style.accent ?? 'terracotta');

  const [resume, setResume] = useState<ResumePayload | null>(initialResume ?? null);
  const [isLoading, setIsLoading] = useState(!initialResume);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionStatus, setActionStatus] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [isUpgrading, setIsUpgrading] = useState(false);

  const requestOptions: ResumeRequestOptions = useMemo(
    () => ({
      sections: selectedSections,
      projectIds: hasExplicitProjectSelection ? selectedProjectIds : undefined,
      includePhone,
      includeEmail,
      lang,
      template,
      accent,
    }),
    [selectedSections, selectedProjectIds, hasExplicitProjectSelection, includePhone, includeEmail, lang, template, accent],
  );

  const loadResume = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await fetchSeekerResumeApi(requestOptions);
      setResume(data);
      if (!hasExplicitProjectSelection && data.selectedProjectIds.length > 0) {
        setSelectedProjectIds(data.selectedProjectIds);
      }
    } catch {
      setLoadError(t('resumeLoadFailed'));
    } finally {
      setIsLoading(false);
    }
  }, [requestOptions, hasExplicitProjectSelection, t]);

  const didMountRef = useRef(false);
  useEffect(() => {
    if (initialResume && !didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    didMountRef.current = true;
    void loadResume();
  }, [loadResume, initialResume]);

  const isPro = resume?.entitlement.tier === 'pro';
  const hasPhoto = Boolean(resume?.photoUrl);
  const effectiveTemplate: ResumeTemplate = resume?.style.template ?? 'classic';
  const effectiveAccent: ResumeAccent = resume?.style.accent ?? 'terracotta';
  const accentHex = RESUME_ACCENT_HEX[effectiveAccent];
  const showWatermark = resume?.style.showWatermark !== false;
  const showFooterBranding = resume?.style.showFooterBranding !== false;

  const isModern = effectiveTemplate === 'modern';
  const isMinimal = effectiveTemplate === 'minimal';

  const toggleSection = (key: ResumeSectionKey) => {
    setSelectedSections((prev) => {
      const exists = prev.includes(key);
      if (exists && prev.length === 1) return prev;
      const next = exists ? prev.filter((item) => item !== key) : [...prev, key];
      return RESUME_SECTION_ORDER.filter((item) => next.includes(item));
    });
  };

  const toggleProject = (projectId: string) => {
    setHasExplicitProjectSelection(true);
    setSelectedProjectIds((prev) => {
      if (prev.includes(projectId)) return prev.filter((id) => id !== projectId);
      if (prev.length >= RESUME_MAX_PROJECTS) return prev;
      return [...prev, projectId];
    });
  };

  const handlePhotoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setIsUploadingPhoto(true);
    setActionError(null);
    setActionStatus(t('resumeUploadingPhoto'));
    try {
      await uploadSeekerMediaApi(file, 'photo');
      setActionStatus(t('resumePhotoUploaded'));
      await loadResume();
    } catch {
      setActionStatus(null);
      setActionError(t('resumePhotoUploadFailed'));
    } finally {
      setIsUploadingPhoto(false);
      event.target.value = '';
    }
  };

  const handleDownload = async () => {
    if (!hasPhoto) {
      setActionError(t('resumePhotoRequiredDesc'));
      return;
    }
    if (isDownloading) return;
    setIsDownloading(true);
    setActionError(null);
    setActionStatus(t('resumePreparing'));
    try {
      await downloadSeekerPdfApi(resume?.fullName || profile.name, requestOptions);
      setActionStatus(t('resumeReady'));
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      setActionStatus(null);
      setActionError(
        code === 'PHOTO_REQUIRED_FOR_RESUME'
          ? t('resumePhotoRequiredDesc')
          : code === 'RESUME_PENDING'
            ? t('resumePending')
            : t('resumeUnavailable'),
      );
    } finally {
      setIsDownloading(false);
    }
  };

  const handlePrintPdf = async () => {
    if (!hasPhoto) {
      setActionError(t('resumePhotoRequiredDesc'));
      return;
    }
    if (isPrinting) return;
    setIsPrinting(true);
    setActionError(null);
    setActionStatus(t('resumePreparing'));
    try {
      const outcome = await openSeekerPdfForPrintApi(requestOptions, resume?.fullName || profile.name);
      setActionStatus(outcome === 'printed' ? t('resumePrintOpened') : t('resumePrintDownloaded'));
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      setActionStatus(null);
      setActionError(
        code === 'PHOTO_REQUIRED_FOR_RESUME'
          ? t('resumePhotoRequiredDesc')
          : code === 'RESUME_PENDING'
            ? t('resumePending')
            : t('resumeUnavailable'),
      );
    } finally {
      setIsPrinting(false);
    }
  };

  const pollEntitlementAfterCheckout = async () => {
    setActionStatus(t('resumeStatusPending'));
    for (let attempt = 0; attempt < 10; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      try {
        const ent = await fetchResumeEntitlementApi();
        if (ent.tier === 'pro' && ent.status === 'active') {
          setActionStatus(t('resumeProUnlockedToast'));
          await loadResume();
          return;
        }
        if (ent.status === 'failed') {
          setActionStatus(null);
          setActionError(t('resumeStatusFailed'));
          return;
        }
      } catch {
        // continue polling
      }
    }
  };

  const handleUpgradeToPro = async () => {
    if (isUpgrading) return;
    setIsUpgrading(true);
    setActionError(null);
    try {
      const order = await createResumeProCheckoutApi(crypto.randomUUID());
      const RzpCtor =
        typeof window !== 'undefined'
          ? (window as unknown as { Razorpay?: new (opts: Record<string, unknown>) => { open: () => void } }).Razorpay
          : undefined;
      if (typeof RzpCtor === 'function') {
        const rzp = new RzpCtor({
          key: order.keyId,
          amount: order.amountPaise,
          currency: order.currency,
          order_id: order.orderId,
          name: 'JobsClick',
          description: t('resumeUpgradeConfirm'),
          handler: () => {
            // Never grant Pro on client callback — poll until verified webhook unlocks it
            void pollEntitlementAfterCheckout();
          },
          modal: {
            ondismiss: () => {
              setIsUpgrading(false);
            },
          },
        });
        rzp.open();
      } else {
        setActionStatus(t('resumeStatusPending'));
        await loadResume();
      }
    } catch {
      setActionError(t('resumeCheckoutError'));
    } finally {
      setIsUpgrading(false);
    }
  };

  const enabledSet = new Set<ResumeSectionKey>(selectedSections);
  const copy = PDF_HEADINGS[lang];
  const locationLine = [resume?.city, resume?.state].filter(Boolean).join(', ');
  const expText =
    typeof resume?.experienceYears === 'number'
      ? resume.experienceYears > 0
        ? copy.yearsExp(resume.experienceYears)
        : copy.fresher
      : undefined;
  const metaParts = [locationLine, expText].filter(Boolean);
  const priceInr = Math.round((resume?.entitlement.pricePaise ?? 9900) / 100);

  const hasAnySectionContent = Boolean(
    resume &&
      ((enabledSet.has('summary') && resume.summary) ||
        (enabledSet.has('skills') && resume.skills.length > 0) ||
        (enabledSet.has('experience') && resume.experience.length > 0) ||
        (enabledSet.has('projects') && resume.projects.length > 0) ||
        (enabledSet.has('education') && resume.education.length > 0) ||
        (enabledSet.has('certifications') && resume.certifications.length > 0) ||
        (enabledSet.has('languages') && resume.languages.length > 0)),
  );

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start">
      {/* LEFT PANEL: CONTROLS */}
      <aside className="space-y-4 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm sm:p-5 lg:sticky lg:top-20">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">
            {t('cvHeading')}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">{t('resumeA4Hint')}</p>
        </div>

        {/* Mandatory Photo Gate */}
        {!hasPhoto && resume && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
            <div className="flex items-start gap-2">
              <Camera className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <div className="min-w-0 flex-1 space-y-2">
                <p className="font-semibold">{t('resumePhotoRequiredTitle')}</p>
                <p className="text-amber-900/85">{t('resumePhotoRequiredDesc')}</p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isUploadingPhoto}
                  isLoading={isUploadingPhoto}
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-9 rounded-lg border-amber-300 bg-white text-xs text-amber-950 hover:bg-amber-100"
                >
                  {isUploadingPhoto ? t('resumeUploadingPhoto') : t('resumeUploadPhoto')}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Primary Export Actions */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={!hasPhoto || isDownloading || isLoading}
            isLoading={isDownloading}
            onClick={handleDownload}
            className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>{isDownloading ? t('downloading') : t('downloadPdf')}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!hasPhoto || isPrinting || isLoading}
            isLoading={isPrinting}
            onClick={handlePrintPdf}
            className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl"
          >
            <Printer className="h-4 w-4 text-slate-600" aria-hidden="true" />
            <span>{t('printResume')}</span>
          </Button>
        </div>

        {(actionStatus || actionError) && (
          <p
            role={actionError ? 'alert' : 'status'}
            className={`rounded-xl px-3 py-2 text-xs font-medium ${
              actionError
                ? 'border border-red-200 bg-red-50 text-red-800'
                : 'border border-slate-200 bg-slate-50 text-slate-700'
            }`}
          >
            {actionError || actionStatus}
          </p>
        )}

        {resume && resume.warnings.length > 0 && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{t('resumeLengthWarning')}</span>
          </div>
        )}

        {/* Free / Pro Plan Card */}
        <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-900">
              {t('resumePlanHeading')}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                isPro
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              {isPro ? t('resumeTierPro') : t('resumeTierFree')}
            </span>
          </div>
          <p className="text-xs text-slate-600">
            {isPro ? t('resumeProDesc') : t('resumeFreeDesc')}
          </p>
          {resume?.entitlement.status === 'pending' && (
            <p className="text-xs font-medium text-amber-800">{t('resumeStatusPending')}</p>
          )}
          {resume?.entitlement.status === 'failed' && (
            <p className="text-xs font-medium text-red-700">{t('resumeStatusFailed')}</p>
          )}
          {resume?.entitlement.status === 'refunded' && (
            <p className="text-xs font-medium text-slate-700">{t('resumeStatusRefunded')}</p>
          )}
          {!isPro && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              isLoading={isUpgrading}
              onClick={handleUpgradeToPro}
              className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border-[#C2410C]/40 bg-white text-xs font-semibold text-[#C2410C] hover:bg-orange-50"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {t('resumeUpgradePro')} — ₹{priceInr}
              </span>
            </Button>
          )}
        </div>

        {/* Templates */}
        <div className="space-y-2 border-t border-slate-100 pt-3">
          <p className="text-xs font-semibold text-slate-700">{t('resumeTemplatesLabel')}</p>
          <div className="grid grid-cols-3 gap-1.5">
            {TEMPLATE_OPTIONS.map((opt) => {
              const locked = opt.pro && !isPro;
              const active = effectiveTemplate === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={locked}
                  onClick={() => setTemplate(opt.id)}
                  className={`flex min-h-10 flex-col items-center justify-center rounded-xl border px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                    active
                      ? 'border-[#C2410C] bg-orange-50 text-[#9A3412]'
                      : locked
                        ? 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <span>{t(opt.labelKey)}</span>
                  {locked && (
                    <span className="mt-0.5 inline-flex items-center gap-0.5 text-[10px] font-medium">
                      <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                      {t('resumeProOnlyBadge')}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Accent Colours */}
        <div className="space-y-2 border-t border-slate-100 pt-3">
          <p className="text-xs font-semibold text-slate-700">{t('resumeAccentLabel')}</p>
          <div className="flex flex-wrap gap-2">
            {ACCENT_OPTIONS.map((opt) => {
              const locked = opt.pro && !isPro;
              const active = effectiveAccent === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={locked}
                  aria-label={`${opt.id}${locked ? ' (Pro)' : ''}`}
                  aria-pressed={active}
                  onClick={() => setAccent(opt.id)}
                  className={`relative grid size-9 place-items-center rounded-full border-2 transition-transform ${
                    active ? 'scale-105 border-slate-900' : 'border-transparent'
                  } ${locked ? 'cursor-not-allowed opacity-45' : 'cursor-pointer hover:scale-105'}`}
                >
                  <span
                    className="size-6 rounded-full"
                    style={{ backgroundColor: RESUME_ACCENT_HEX[opt.id] }}
                  />
                  {locked && (
                    <Lock className="absolute h-3 w-3 text-white drop-shadow" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Language Toggle */}
        <div className="space-y-2 border-t border-slate-100 pt-3">
          <p className="text-xs font-semibold text-slate-700">{t('resumeLanguageLabel')}</p>
          <div className="inline-flex w-full rounded-xl border border-slate-200 bg-slate-50 p-1">
            {(['en', 'hi'] as const).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setLang(code)}
                aria-pressed={lang === code}
                className={`min-h-9 flex-1 rounded-lg px-3 text-xs font-semibold transition-colors ${
                  lang === code
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {code === 'en' ? 'English' : 'हिन्दी'}
              </button>
            ))}
          </div>
        </div>

        {/* Top-Level Contact Visibility Controls (Phone & Email independent) */}
        <div className="space-y-2 border-t border-slate-100 pt-3">
          <label className="flex min-h-9 cursor-pointer items-center gap-2.5 text-xs font-medium text-slate-800">
            <input
              type="checkbox"
              checked={includePhone}
              onChange={(e) => setIncludePhone(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#C2410C] focus:ring-[#C2410C]"
            />
            <span>{t('resumeShowPhone')}</span>
          </label>
          <label className="flex min-h-9 cursor-pointer items-center gap-2.5 text-xs font-medium text-slate-800">
            <input
              type="checkbox"
              checked={includeEmail}
              onChange={(e) => setIncludeEmail(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#C2410C] focus:ring-[#C2410C]"
            />
            <span>{t('resumeShowEmail')}</span>
          </label>
          <p className="text-[11px] leading-snug text-slate-500">{t('resumeContactPrivateNote')}</p>
        </div>

        {/* Sections */}
        <div className="space-y-2 border-t border-slate-100 pt-3">
          <p className="text-xs font-semibold text-slate-700">{t('resumeChooseSections')}</p>
          <div className="flex flex-wrap gap-1.5">
            {RESUME_SECTION_ORDER.map((sectionKey) => {
              const checked = enabledSet.has(sectionKey);
              return (
                <label
                  key={sectionKey}
                  className={`flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                    checked
                      ? 'border-[#C2410C]/40 bg-orange-50/70 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleSection(sectionKey)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-[#C2410C] focus:ring-[#C2410C]"
                  />
                  <span>{t(SECTION_LABEL_KEYS[sectionKey])}</span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Owner-Selected Projects (up to 3) */}
        {resume && resume.availableProjects.length > 0 && enabledSet.has('projects') && (
          <div className="space-y-2 border-t border-slate-100 pt-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-700">{t('resumeSelectProjects')}</p>
              <span className="text-xs tabular-nums text-slate-500">
                {selectedProjectIds.length}/{RESUME_MAX_PROJECTS}
              </span>
            </div>
            <div className="space-y-1.5">
              {resume.availableProjects.map((proj) => {
                const checked = selectedProjectIds.includes(proj.id);
                const disabled = !checked && selectedProjectIds.length >= RESUME_MAX_PROJECTS;
                return (
                  <label
                    key={proj.id}
                    className={`flex min-h-9 items-center gap-2 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                      checked
                        ? 'border-[#C2410C]/40 bg-orange-50/70 text-slate-900'
                        : disabled
                          ? 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400'
                          : 'cursor-pointer border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={disabled}
                      onChange={() => toggleProject(proj.id)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-[#C2410C] focus:ring-[#C2410C]"
                    />
                    <span className="truncate">{proj.title}</span>
                  </label>
                );
              })}
            </div>
          </div>
        )}
      </aside>

      {/* RIGHT PANEL: LIVE A4 PREVIEW */}
      <div className="min-w-0">
        {isLoading && !resume && (
          <div
            role="status"
            aria-label={t('loading')}
            className="h-[680px] animate-pulse rounded-2xl border border-slate-200 bg-white"
          />
        )}

        {loadError && !resume && (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-red-200 bg-red-50/60 p-8 text-center">
            <p className="text-sm font-medium text-red-900">{loadError}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void loadResume()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-white"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>{t('resumeRetry')}</span>
            </Button>
          </div>
        )}

        {resume && (
          <article
            id="candidate-cv-sheet"
            lang={lang}
            className="relative mx-auto w-full max-w-[794px] overflow-hidden rounded-2xl border border-slate-200 bg-white px-6 py-8 shadow-[0_12px_36px_-18px_rgba(15,23,42,0.18)] sm:px-11 sm:py-10"
          >
            {/* Faint Free-tier watermark */}
            {showWatermark && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
              >
                <span className="-rotate-[28deg] select-none text-6xl font-extrabold tracking-[0.2em] text-slate-900/[0.05] sm:text-7xl">
                  JobsClick
                </span>
              </div>
            )}

            {/* 1. HEADER: Real JobsClick Logo + Photo + Identity + Social Links */}
            <header
              className={`relative border-b pb-5 ${isModern ? 'border-l-4 pl-4' : ''}`}
              style={{
                borderBottomColor: isMinimal ? '#CBD5E1' : accentHex,
                borderBottomWidth: isMinimal ? '1px' : '2px',
                borderLeftColor: isModern ? accentHex : undefined,
              }}
            >
              <div className="mb-4 flex items-center justify-between gap-3">
                <img
                  src="/jobsclick-logo.svg"
                  alt="JobsClick"
                  className="h-6 w-auto object-contain"
                />
                {resume.isVerified === true && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-emerald-800">
                    <CheckCircle2 className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                    <span>{copy.verified}</span>
                  </span>
                )}
              </div>

              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                {resume.photoUrl ? (
                  <img
                    src={resume.photoUrl}
                    alt={resume.fullName}
                    className={`size-16 shrink-0 border border-slate-200 object-cover ${
                      isModern ? 'rounded-xl' : 'rounded-full'
                    }`}
                  />
                ) : (
                  <div
                    className={`grid size-16 shrink-0 place-items-center border border-dashed border-amber-300 bg-amber-50 text-amber-700 ${
                      isModern ? 'rounded-xl' : 'rounded-full'
                    }`}
                    aria-hidden="true"
                  >
                    <Camera className="h-6 w-6" />
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                    {resume.fullName || '—'}
                  </h1>
                  {resume.headline && (
                    <p className="mt-0.5 text-sm font-medium text-slate-700 sm:text-base">
                      {resume.headline}
                    </p>
                  )}
                  {metaParts.length > 0 && (
                    <p className="mt-1.5 text-xs tabular-nums text-slate-600">
                      {metaParts.join('  •  ')}
                    </p>
                  )}
                  {resume.contact && (resume.contact.phone || resume.contact.email) && (
                    <p className="mt-1 text-xs tabular-nums text-slate-600">
                      {[
                        resume.contact.phone ? `${copy.phone}: ${resume.contact.phone}` : null,
                        resume.contact.email ? `${copy.email}: ${resume.contact.email}` : null,
                      ]
                        .filter(Boolean)
                        .join('  •  ')}
                    </p>
                  )}
                  {(resume.publicProfileUrl || resume.socialLinks.length > 0) && (
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium">
                      {resume.publicProfileUrl && (
                        <a
                          href={resume.publicProfileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="break-all hover:underline"
                          style={{ color: accentHex }}
                        >
                          {resume.publicProfileUrl}
                        </a>
                      )}
                      {resume.socialLinks.map((link, idx) => (
                        <a
                          key={idx}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="hover:underline"
                          style={{ color: accentHex }}
                        >
                          {link.platform.charAt(0).toUpperCase() + link.platform.slice(1)}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </header>

            {/* Single-Column Sections Body */}
            <div className="relative mt-6 space-y-5">
              {!hasAnySectionContent && (
                <p className="py-6 text-center text-sm text-slate-500">{t('resumeEmptyState')}</p>
              )}

              {/* 2. SUMMARY */}
              {enabledSet.has('summary') && resume.summary && (
                <section className="space-y-2">
                  <h2
                    className={`border-b border-slate-200 pb-1 text-xs font-bold tracking-wider ${
                      lang === 'hi' ? '' : 'uppercase'
                    }`}
                    style={{ color: isMinimal ? '#0F172A' : accentHex }}
                  >
                    {copy.summary}
                  </h2>
                  <div
                    className={isModern ? 'border-l-2 bg-slate-50 px-3 py-2' : ''}
                    style={isModern ? { borderLeftColor: accentHex } : undefined}
                  >
                    <SafeMarkdownText content={resume.summary} className="text-sm leading-relaxed" />
                  </div>
                </section>
              )}

              {/* 3. SKILLS */}
              {enabledSet.has('skills') && resume.skills.length > 0 && (
                <section className="space-y-2">
                  <h2
                    className={`border-b border-slate-200 pb-1 text-xs font-bold tracking-wider ${
                      lang === 'hi' ? '' : 'uppercase'
                    }`}
                    style={{ color: isMinimal ? '#0F172A' : accentHex }}
                  >
                    {copy.skills}
                  </h2>
                  <div className="flex flex-wrap gap-1.5">
                    {resume.skills.map((skill, idx) => (
                      <span
                        key={`${skill}-${idx}`}
                        className="rounded-md border px-2.5 py-1 text-xs font-medium text-slate-800"
                        style={{
                          borderColor: isModern ? accentHex : '#CBD5E1',
                          backgroundColor: isMinimal ? '#FFFFFF' : '#F8FAFC',
                        }}
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </section>
              )}

              {/* 4. EXPERIENCE */}
              {enabledSet.has('experience') && resume.experience.length > 0 && (
                <section className="space-y-2.5">
                  <h2
                    className={`border-b border-slate-200 pb-1 text-xs font-bold tracking-wider ${
                      lang === 'hi' ? '' : 'uppercase'
                    }`}
                    style={{ color: isMinimal ? '#0F172A' : accentHex }}
                  >
                    {copy.experience}
                  </h2>
                  <div className="space-y-3">
                    {resume.experience.map((exp, idx) => {
                      const dates = [exp.startDate, exp.isCurrent ? copy.present : exp.endDate]
                        .filter(Boolean)
                        .join(' – ');
                      return (
                        <div key={idx} className="space-y-0.5 break-inside-avoid">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <h3 className="text-sm font-bold text-slate-900">{exp.role}</h3>
                            {dates && (
                              <span className="text-xs tabular-nums text-slate-500">{dates}</span>
                            )}
                          </div>
                          <p className="text-xs font-medium text-slate-600">
                            {[exp.company, exp.location].filter(Boolean).join(' • ')}
                          </p>
                          {exp.description && (
                            <SafeMarkdownText content={exp.description} className="pt-1 text-xs" />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* 5. PROJECTS */}
              {enabledSet.has('projects') && resume.projects.length > 0 && (
                <section className="space-y-2.5">
                  <h2
                    className={`border-b border-slate-200 pb-1 text-xs font-bold tracking-wider ${
                      lang === 'hi' ? '' : 'uppercase'
                    }`}
                    style={{ color: isMinimal ? '#0F172A' : accentHex }}
                  >
                    {copy.projects}
                  </h2>
                  <div className="space-y-3">
                    {resume.projects.slice(0, RESUME_MAX_PROJECTS).map((proj, idx) => (
                      <div key={idx} className="space-y-0.5 break-inside-avoid">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h3 className="text-sm font-bold text-slate-900">{proj.title}</h3>
                          {proj.period && (
                            <span className="text-xs tabular-nums text-slate-500">{proj.period}</span>
                          )}
                        </div>
                        {proj.skills.length > 0 && (
                          <p className="text-xs font-medium text-slate-600">
                            {proj.skills.join(', ')}
                          </p>
                        )}
                        {proj.description && (
                          <SafeMarkdownText content={proj.description} className="pt-1 text-xs" />
                        )}
                        {proj.externalUrl && (
                          <a
                            href={proj.externalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 pt-0.5 text-xs font-medium hover:underline"
                            style={{ color: accentHex }}
                          >
                            <span className="break-all">{proj.externalUrl}</span>
                            <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* 6. EDUCATION */}
              {enabledSet.has('education') && resume.education.length > 0 && (
                <section className="space-y-2.5">
                  <h2
                    className={`border-b border-slate-200 pb-1 text-xs font-bold tracking-wider ${
                      lang === 'hi' ? '' : 'uppercase'
                    }`}
                    style={{ color: isMinimal ? '#0F172A' : accentHex }}
                  >
                    {copy.education}
                  </h2>
                  <div className="space-y-2.5">
                    {resume.education.map((edu, idx) => (
                      <div key={idx} className="space-y-0.5 break-inside-avoid">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h3 className="text-sm font-bold text-slate-900">{edu.qualification}</h3>
                          {edu.passingYear && (
                            <span className="text-xs tabular-nums text-slate-500">
                              {edu.passingYear}
                            </span>
                          )}
                        </div>
                        {edu.institution && (
                          <p className="text-xs font-medium text-slate-600">{edu.institution}</p>
                        )}
                        {edu.description && (
                          <SafeMarkdownText content={edu.description} className="pt-1 text-xs" />
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* 7. CERTIFICATIONS */}
              {enabledSet.has('certifications') && resume.certifications.length > 0 && (
                <section className="space-y-2.5">
                  <h2
                    className={`border-b border-slate-200 pb-1 text-xs font-bold tracking-wider ${
                      lang === 'hi' ? '' : 'uppercase'
                    }`}
                    style={{ color: isMinimal ? '#0F172A' : accentHex }}
                  >
                    {copy.certifications}
                  </h2>
                  <div className="space-y-2.5">
                    {resume.certifications.map((cert, idx) => (
                      <div key={idx} className="space-y-0.5 break-inside-avoid">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h3 className="text-sm font-bold text-slate-900">{cert.title}</h3>
                          {cert.issueYear && (
                            <span className="text-xs tabular-nums text-slate-500">
                              {cert.issueYear}
                            </span>
                          )}
                        </div>
                        {cert.issuer && (
                          <p className="text-xs font-medium text-slate-600">{cert.issuer}</p>
                        )}
                        {cert.description && (
                          <SafeMarkdownText content={cert.description} className="pt-1 text-xs" />
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* 8. LANGUAGES */}
              {enabledSet.has('languages') && resume.languages.length > 0 && (
                <section className="space-y-2 break-inside-avoid">
                  <h2
                    className={`border-b border-slate-200 pb-1 text-xs font-bold tracking-wider ${
                      lang === 'hi' ? '' : 'uppercase'
                    }`}
                    style={{ color: isMinimal ? '#0F172A' : accentHex }}
                  >
                    {copy.languages}
                  </h2>
                  <p className="text-sm text-slate-700">{resume.languages.join('  •  ')}</p>
                </section>
              )}
            </div>

            {/* Footer branding shown on Free only; Pro removes footer branding (keeps header logo) */}
            {(showFooterBranding || resume.publicProfileUrl) && (
              <footer className="relative mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-xs">
                <span className="font-semibold text-slate-500">
                  {showFooterBranding ? 'JobsClick' : ''}
                </span>
                {resume.publicProfileUrl && (
                  <a
                    href={resume.publicProfileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="break-all font-medium hover:underline"
                    style={{ color: accentHex }}
                  >
                    {resume.publicProfileUrl}
                  </a>
                )}
              </footer>
            )}
          </article>
        )}
      </div>
    </div>
  );
}
