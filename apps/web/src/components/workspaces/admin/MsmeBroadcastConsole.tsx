'use client';

import React, { useState, useMemo, useEffect } from 'react';
import * as Sentry from '@sentry/nextjs';
import { useTranslations } from 'next-intl';
import {
  Send,
  Radio,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  Users,
  Layers,
  IndianRupee,
  ShieldCheck,
  FileText,
} from 'lucide-react';

export interface BroadcastFiltersState {
  district: string;
  sector: string;
  companySize: string;
}

export interface DltTemplateOption {
  id: string;
  name: string;
  templateText: string;
  language: 'en' | 'hi';
}

const DEFAULT_TEMPLATES: DltTemplateOption[] = [];

const DISTRICT_OPTIONS = [
  'All Districts',
  'Bhopal',
  'Indore',
  'Gwalior',
  'Jabalpur',
  'Ujjain',
  'Sagar',
  'Rewa',
  'Satna',
];

const SECTOR_OPTIONS = [
  'All Sectors',
  'Manufacturing',
  'Textiles',
  'Agro & Food Processing',
  'IT & Electronics',
  'Automotive & Engineering',
  'Pharmaceuticals',
];

const SIZE_OPTIONS = [
  { value: 'all', labelKey: 'allSizes' },
  { value: 'micro', labelKey: 'micro' },
  { value: 'small', labelKey: 'small' },
  { value: 'medium', labelKey: 'medium' },
] as const;

export interface MsmeBroadcastConsoleProps {
  readonly onDispatch?: (payload: {
    filters: BroadcastFiltersState;
    templateId: string;
    variables: Record<string, string>;
    confirmationToken: string;
  }) => Promise<{ campaignId: string }>;
}

interface CostPreviewResponse {
  recipientCount: number;
  encoding: string;
  segmentCount: number;
  graphemeCount: number;
  costPerSmsPaise: number;
  totalCostPaise: number;
  totalCostInr: number;
  previewText?: string;
  audienceDigest?: string;
}

export function MsmeBroadcastConsole({ onDispatch }: MsmeBroadcastConsoleProps) {
  const t = useTranslations('MsmeBroadcast');

  const [filters, setFilters] = useState<BroadcastFiltersState>({
    district: 'All Districts',
    sector: 'All Sectors',
    companySize: 'all',
  });

  const [channel, setChannel] = useState<'email' | 'sms'>('email');
  const [emailSubject, setEmailSubject] = useState<string>('Important Notice from JobsClick');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(DEFAULT_TEMPLATES[0]?.id || '');
  const [customNotice, setCustomNotice] = useState<string>(
    'Quarterly industrial subsidy filing window is now open until 30th of this month.',
  );
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [confirmInput, setConfirmInput] = useState('');
  const [isDispatching, setIsDispatching] = useState(false);
  const [dispatchSuccessId, setDispatchSuccessId] = useState<string | null>(null);
  const [serverQuote, setServerQuote] = useState<CostPreviewResponse | null>(null);
  const [isQuoteLoading, setIsQuoteLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const effectiveTemplateId = channel === 'email' ? 'EMAIL_NOTICE' : selectedTemplateId;

  // Fetch real cost preview from server quote API
  useEffect(() => {
    if (channel === 'sms' && !selectedTemplateId) {
      setServerQuote(null);
      setIsQuoteLoading(false);
      return;
    }

    let isMounted = true;
    setIsQuoteLoading(true);

    const reqBody = {
      channel,
      subject: channel === 'email' ? emailSubject : undefined,
      filters: {
        district: filters.district === 'All Districts' ? undefined : filters.district,
        sector: filters.sector === 'All Sectors' ? undefined : filters.sector,
        companySize: filters.companySize === 'all' ? undefined : filters.companySize,
      },
      templateId: effectiveTemplateId,
      variables: { message: customNotice },
    };

    fetch('/api/bff/admin/broadcast/preview', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(reqBody),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: CostPreviewResponse | null) => {
        if (!isMounted || !data) return;
        setServerQuote(data);
      })
      .catch((err) => {
        Sentry.captureException(err);
      })
      .finally(() => {
        if (isMounted) setIsQuoteLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [channel, emailSubject, effectiveTemplateId, filters, selectedTemplateId, customNotice]);

  // Selected DLT template
  const currentTemplate = useMemo<DltTemplateOption | undefined>(() => {
    return (
      DEFAULT_TEMPLATES.find((tpl) => tpl.id === selectedTemplateId) ??
      DEFAULT_TEMPLATES[0]
    );
  }, [selectedTemplateId]);

  // Interpolated message preview
  const interpolatedMessage = useMemo(() => {
    if (channel === 'email') return customNotice;
    if (!currentTemplate) return '';
    const raw = currentTemplate.templateText;
    const targetDistrict = filters.district === 'All Districts' ? 'All Districts' : filters.district;
    const targetSector = filters.sector === 'All Sectors' ? 'All Sectors' : filters.sector;

    return raw
      .replace('{#companyName#}', 'Registered Enterprise')
      .replace('{#district#}', targetDistrict)
      .replace('{#sector#}', targetSector)
      .replace('{#message#}', customNotice);
  }, [channel, currentTemplate, filters, customNotice]);

  // Telecom encoding & Server-Backed Segment calculation
  const segmentCalculation = useMemo(() => {
    const text = interpolatedMessage;
    const isUnicode = /[^\u0000-\u007F]/.test(text) || currentTemplate?.language === 'hi';
    const charCount = Array.from(text).length;

    if (serverQuote) {
      return {
        encoding: serverQuote.encoding,
        isUnicode,
        charCount,
        segmentCount: serverQuote.segmentCount,
        audienceCount: serverQuote.recipientCount,
        costPerSegmentPaise: serverQuote.costPerSmsPaise || 20,
        totalCostInr: serverQuote.totalCostInr,
      };
    }

    return {
      encoding: isUnicode ? 'UCS-2 (Unicode Hindi)' : 'GSM-7 (Standard ASCII)',
      isUnicode,
      charCount,
      segmentCount: 1,
      audienceCount: 0,
      costPerSegmentPaise: 20,
      totalCostInr: 0,
    };
  }, [interpolatedMessage, currentTemplate, serverQuote]);

  const handleOpenConfirmModal = () => {
    setConfirmInput('');
    setIsModalOpen(true);
  };

  const handleExecuteDispatch = async () => {
    if (confirmInput.trim().toUpperCase() !== 'CONFIRM') return;

    const confirmationToken = serverQuote?.audienceDigest
      ? `CONFIRM_${serverQuote.audienceDigest.slice(0, 16)}`
      : 'CONFIRM_DISPATCH_AUTHORIZED';

    setIsDispatching(true);
    setErrorMsg(null);
    try {
      if (onDispatch) {
        const res = await onDispatch({
          filters,
          templateId: selectedTemplateId,
          variables: { message: customNotice },
          confirmationToken,
        });
        setDispatchSuccessId(res.campaignId);
      } else {
        const response = await fetch('/api/bff/admin/broadcast/dispatch', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            channel,
            subject: channel === 'email' ? emailSubject : undefined,
            filters: {
              district: filters.district === 'All Districts' ? undefined : filters.district,
              sector: filters.sector === 'All Sectors' ? undefined : filters.sector,
              companySize: filters.companySize === 'all' ? undefined : filters.companySize,
            },
            templateId: effectiveTemplateId,
            variables: { message: customNotice },
            confirmationToken,
            expectedAudienceDigest: serverQuote?.audienceDigest,
          }),
        });

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          throw new Error(errData?.message || `Broadcast dispatch failed (${response.status})`);
        }

        const data = await response.json();
        if (!data?.campaignId) {
          throw new Error('Server response missing campaign ID');
        }
        setDispatchSuccessId(data.campaignId);
      }
      setIsModalOpen(false);
    } catch (err) {
      Sentry.captureException(err);
      setErrorMsg(err instanceof Error ? err.message : 'Broadcast dispatch failed.');
      setIsModalOpen(false);
    } finally {
      setIsDispatching(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-orange-50 to-amber-50 rounded-2xl p-6 border border-orange-200">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-orange-500 text-white flex items-center justify-center font-bold">
            <Radio className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-gray-900">{t('title')}</h2>
            <p className="text-xs text-gray-600 mt-0.5">{t('subtitle')}</p>
          </div>
        </div>
      </div>

      {dispatchSuccessId && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-center gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <div className="text-xs">
            <span className="font-bold text-emerald-900">{t('dispatchSuccess')}</span>
            <span className="block text-emerald-700 font-mono mt-0.5">
              Campaign ID: {dispatchSuccessId} • Queued to BullMQ broadcast-queue
            </span>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
          <div className="text-xs">
            <span className="font-bold text-red-900">Broadcast Dispatch Failed</span>
            <span className="block text-red-700 mt-0.5">{errorMsg}</span>
          </div>
        </div>
      )}

      {/* Filter Matrix & Template Selection */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Targeting Filters & Message Body */}
        <div className="lg:col-span-2 space-y-5 bg-white p-6 rounded-2xl border border-gray-200 shadow-xs">
          <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
            <Layers className="w-4 h-4 text-orange-600" />
            <span>Targeting & Filter Criteria</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* District */}
            <div>
              <label htmlFor="select-district" className="block text-xs font-semibold text-gray-700 mb-1">
                {t('filterDistrict')}
              </label>
              <select
                id="select-district"
                value={filters.district}
                onChange={(e) => setFilters({ ...filters, district: e.target.value })}
                className="w-full text-xs rounded-lg border border-gray-300 p-2.5 bg-white focus:ring-2 focus:ring-orange-500"
              >
                {DISTRICT_OPTIONS.map((d) => (
                  <option key={d} value={d}>
                    {d === 'All Districts' ? t('allDistricts') : d}
                  </option>
                ))}
              </select>
            </div>

            {/* Sector */}
            <div>
              <label htmlFor="select-sector" className="block text-xs font-semibold text-gray-700 mb-1">
                {t('filterSector')}
              </label>
              <select
                id="select-sector"
                value={filters.sector}
                onChange={(e) => setFilters({ ...filters, sector: e.target.value })}
                className="w-full text-xs rounded-lg border border-gray-300 p-2.5 bg-white focus:ring-2 focus:ring-orange-500"
              >
                {SECTOR_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s === 'All Sectors' ? t('allSectors') : s}
                  </option>
                ))}
              </select>
            </div>

            {/* Size */}
            <div>
              <label htmlFor="select-size" className="block text-xs font-semibold text-gray-700 mb-1">
                {t('filterSize')}
              </label>
              <select
                id="select-size"
                value={filters.companySize}
                onChange={(e) => setFilters({ ...filters, companySize: e.target.value })}
                className="w-full text-xs rounded-lg border border-gray-300 p-2.5 bg-white focus:ring-2 focus:ring-orange-500"
              >
                {SIZE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {t(opt.labelKey)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Channel Toggle (Email-first recommended) */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setChannel('email')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                channel === 'email'
                  ? 'bg-orange-600 text-white border-orange-600'
                  : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
              }`}
            >
              Email (Recommended • ₹0)
            </button>
            <button
              type="button"
              onClick={() => setChannel('sms')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                channel === 'sms'
                  ? 'bg-orange-600 text-white border-orange-600'
                  : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
              }`}
            >
              SMS (DLT Required)
            </button>
          </div>

          {channel === 'email' ? (
            <div>
              <label htmlFor="input-email-subject" className="block text-xs font-semibold text-gray-700 mb-1">
                Email Subject
              </label>
              <input
                id="input-email-subject"
                type="text"
                value={emailSubject}
                onChange={(e) => setEmailSubject(e.target.value)}
                className="w-full text-xs rounded-lg border border-gray-300 p-2.5 bg-white focus:ring-2 focus:ring-orange-500"
                placeholder="Important Notice from JobsClick"
              />
              <span className="text-[11px] text-gray-500 mt-1 block">
                Delivered via Resend email first. MSMEs can later link &amp; verify their phone with OTP using the approved DLT template.
              </span>
            </div>
          ) : (
          /* DLT Template Selector */
          <div>
            <label htmlFor="select-template" className="block text-xs font-semibold text-gray-700 mb-1">
              {t('dltTemplate')}
            </label>
            <select
              id="select-template"
              value={selectedTemplateId}
              onChange={(e) => setSelectedTemplateId(e.target.value)}
              disabled={DEFAULT_TEMPLATES.length === 0}
              className="w-full text-xs rounded-lg border border-gray-300 p-2.5 bg-white focus:ring-2 focus:ring-orange-500 disabled:bg-gray-100 disabled:text-gray-500"
            >
              {DEFAULT_TEMPLATES.length === 0 ? (
                <option value="">No approved DLT broadcast templates</option>
              ) : (
                DEFAULT_TEMPLATES.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name} ({tpl.id})
                  </option>
                ))
              )}
            </select>
            <span className="text-[11px] text-gray-500 mt-1 block">
              Registered Sender Header: <strong className="text-gray-700">JOBSCK</strong> • TRAI Principal Entity Active
            </span>
          </div>
          )}

          {/* Custom Message Field */}
          <div>
            <label htmlFor="textarea-custom-notice" className="block text-xs font-semibold text-gray-700 mb-1">
              {t('customMessage')}
            </label>
            <textarea
              id="textarea-custom-notice"
              rows={3}
              value={customNotice}
              onChange={(e) => setCustomNotice(e.target.value)}
              className="w-full text-xs rounded-lg border border-gray-300 p-3 focus:ring-2 focus:ring-orange-500"
              placeholder="Enter details to interpolate into {#message#} parameter"
            />
          </div>

          {/* Rendered Payload Preview */}
          <div className="bg-gray-50 border border-gray-200 rounded-xl p-4">
            <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-1">
              {channel === 'email' ? 'Email Message Preview' : 'Interpolated DLT Payload Preview'}
            </span>
            <p className="text-xs text-gray-800 font-mono whitespace-pre-wrap leading-relaxed">
              {channel === 'email' || currentTemplate
                ? interpolatedMessage
                : 'No approved DLT broadcast template is configured yet. Dispatch is disabled until a TRAI/DLT template is added.'}
            </p>
          </div>
        </div>

        {/* Right Column: Dynamic Cost & Telecom Preview Card */}
        <div className="space-y-5 bg-white p-6 rounded-2xl border border-gray-200 shadow-xs flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2 mb-4">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>{t('previewCardTitle')}</span>
            </h3>

            <div className="space-y-4">
              {/* Audience */}
              <div className="flex items-center justify-between p-3 rounded-xl bg-orange-50/60 border border-orange-100">
                <span className="text-xs font-medium text-gray-600 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-orange-600" />
                  {t('targetedCount')}
                </span>
                <span className="text-sm font-bold text-gray-900">
                  {segmentCalculation.audienceCount.toLocaleString('en-IN')} units
                </span>
              </div>

              {/* Wire Encoding */}
              <div className="flex items-center justify-between p-3 rounded-xl bg-gray-50 border border-gray-100">
                <span className="text-xs font-medium text-gray-600 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-blue-600" />
                  {t('encoding')}
                </span>
                <span
                  className={`text-xs font-semibold px-2 py-0.5 rounded-md ${
                    segmentCalculation.isUnicode
                      ? 'bg-purple-100 text-purple-800'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {segmentCalculation.encoding}
                </span>
              </div>

              {/* Segments */}
              <div className="flex items-center justify-between p-3 rounded-xl bg-gray-50 border border-gray-100">
                <span className="text-xs font-medium text-gray-600 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-indigo-600" />
                  {t('segments')}
                </span>
                <span className="text-xs font-bold text-gray-900">
                  {segmentCalculation.segmentCount} per SMS ({segmentCalculation.charCount} chars)
                </span>
              </div>

              {/* Unit Rate */}
              <div className="flex items-center justify-between p-3 rounded-xl bg-gray-50 border border-gray-100">
                <span className="text-xs font-medium text-gray-600 flex items-center gap-1.5">
                  <IndianRupee className="w-3.5 h-3.5 text-gray-600" />
                  {t('unitRate')}
                </span>
                <span className="text-xs font-medium text-gray-600">
                  ₹0.20 (20 paise) / segment
                </span>
              </div>

              {/* Total Estimated Cost */}
              <div className="p-4 rounded-xl bg-gradient-to-br from-amber-50 to-orange-50 border border-orange-200">
                <span className="text-xs font-semibold text-orange-900 block">
                  {t('totalEstimate')}
                </span>
                <p className="text-2xl font-black text-orange-700 mt-1">
                  ₹{Number(segmentCalculation.totalCostInr).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </p>
                <span className="text-[11px] text-orange-800/80 block mt-0.5">
                  {segmentCalculation.audienceCount} recipients × {segmentCalculation.segmentCount} segments × ₹0.20
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleOpenConfirmModal}
            disabled={isQuoteLoading || isDispatching || (channel === 'sms' && !currentTemplate)}
            className={`w-full mt-4 flex items-center justify-center gap-2 bg-[#F97316] hover:bg-[#EA580C] text-white font-bold py-3 px-4 rounded-xl shadow-sm transition-all text-xs ${
              isQuoteLoading || (channel === 'sms' && !currentTemplate) ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
            }`}
          >
            <Send className="w-4 h-4" />
            <span>{isQuoteLoading ? 'Calculating Quote...' : t('dispatchButton')}</span>
          </button>
        </div>
      </div>

      {/* Two-Step Confirmation Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl border border-gray-200">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-base font-bold text-gray-900">{t('modalTitle')}</h4>
                <p className="text-xs text-gray-500 mt-0.5">Two-Factor Broadcast Authorization</p>
              </div>
            </div>

            <p className="text-xs text-gray-600 bg-amber-50 p-3 rounded-lg border border-amber-200">
              {t('modalWarning')}
            </p>

            <div className="space-y-1 text-xs text-gray-700 bg-gray-50 p-3 rounded-lg border border-gray-200">
              <div className="flex justify-between">
                <span>Target Audience:</span>
                <span className="font-bold">{segmentCalculation.audienceCount} Enterprises</span>
              </div>
              <div className="flex justify-between">
                <span>Projected State Spend:</span>
                <span className="font-bold text-orange-600">₹{segmentCalculation.totalCostInr}</span>
              </div>
              <div className="flex justify-between">
                <span>Template ID:</span>
                <span className="font-mono text-[11px]">{selectedTemplateId}</span>
              </div>
            </div>

            <div>
              <label htmlFor="input-confirm-text" className="block text-xs font-semibold text-gray-700 mb-1">
                {t('modalConfirmPrompt')}
              </label>
              <input
                id="input-confirm-text"
                type="text"
                value={confirmInput}
                onChange={(e) => setConfirmInput(e.target.value)}
                placeholder="CONFIRM"
                className="w-full text-xs font-mono font-bold uppercase rounded-lg border border-gray-300 p-2.5 focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
              >
                {t('cancelButton')}
              </button>
              <button
                type="button"
                disabled={confirmInput.trim().toUpperCase() !== 'CONFIRM' || isDispatching}
                onClick={handleExecuteDispatch}
                className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-xs font-bold text-white shadow-xs cursor-pointer flex items-center gap-1.5"
              >
                {isDispatching ? 'Dispatching...' : t('confirmButton')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
