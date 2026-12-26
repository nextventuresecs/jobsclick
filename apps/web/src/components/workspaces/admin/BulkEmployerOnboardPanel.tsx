'use client';

import React, { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@indian-job-portal/ui';
import { uploadBulkRoster } from '@/lib/bulk-upload';
import {
  pollBatchStatus,
  previewInviteWave,
  queueInviteWave,
  type InvitePreview,
} from '../institution/institutionApi';
import {
  Upload,
  Download,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Building2,
  Clock,
  Sparkles,
  HelpCircle,
} from 'lucide-react';

const MSME_BULK_ONBOARD_ALLOWED_ROLES: ReadonlySet<string> = new Set([
  'msme_admin',
  'msme_dept',
  'admin',
  'platform_admin',
]);

/** Returns true only when the user role is authorized for bulk employer onboarding. */
export function canAccessMsmeBulkOnboard(role: string | null | undefined): boolean {
  return Boolean(role && MSME_BULK_ONBOARD_ALLOWED_ROLES.has(role));
}

interface ParsedCompanyRow {
  readonly companyName: string;
  readonly phone: string;
  readonly ownershipType: string;
  readonly companySize: string;
  readonly sector: string;
  readonly city: string;
  readonly district: string;
  readonly email: string;
  readonly isValidPhone: boolean;
  readonly isValidEmail: boolean;
  readonly isValidContact: boolean;
}

// RFC-4180 compliant CSV line parser respecting quoted commas
function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

function parseCompanyRows(text: string): readonly ParsedCompanyRow[] {
  const lines = text
    .trim()
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  if (lines.length <= 1) return [];

  const headerParts = parseCsvLine(lines[0] || '').map((h) =>
    h
      .toLowerCase()
      .trim()
      .replace(/[\s_-]+/g, ''),
  );

  const emailIdx = headerParts.findIndex((h) => h === 'email' || h === 'emailid' || h === 'mail');
  const phoneIdx = headerParts.findIndex(
    (h) =>
      h === 'phone' ||
      h === 'mobile' ||
      h === 'phonenumber' ||
      h === 'contact' ||
      h === 'mobileno' ||
      h === 'phoneno',
  );
  const nameIdx = headerParts.findIndex(
    (h) => h === 'companyname' || h === 'company' || h === 'enterprise' || h === 'name',
  );
  const ownershipIdx = headerParts.findIndex((h) => h === 'ownershiptype' || h === 'ownership');
  const sizeIdx = headerParts.findIndex((h) => h === 'companysize' || h === 'size');
  const sectorIdx = headerParts.findIndex((h) => h === 'sector' || h === 'industry');
  const cityIdx = headerParts.findIndex((h) => h === 'city');
  const districtIdx = headerParts.findIndex((h) => h === 'district');

  const isExplicitHeader = emailIdx !== -1 || phoneIdx !== -1 || nameIdx !== -1;

  const rows: ParsedCompanyRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i]?.trim();
    if (!line) continue;

    const parts = parseCsvLine(line);
    const companyName = (
      (isExplicitHeader && nameIdx !== -1 ? parts[nameIdx] : parts[0]) || 'Unnamed Company'
    )
      .replace(/"/g, '')
      .trim();
    const rawPhone = (
      (isExplicitHeader && phoneIdx !== -1 ? parts[phoneIdx] : parts[1]) || ''
    ).trim();
    const rawEmail = (
      (isExplicitHeader && emailIdx !== -1 ? parts[emailIdx] : parts[8]) || ''
    ).trim();
    const cleanPhone = rawPhone.replace(/\D/g, '');
    const isValidPhone = cleanPhone.length === 10 && /^[6-9]\d{9}$/.test(cleanPhone);
    const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail.toLowerCase());
    const isValidContact = isValidPhone || isValidEmail;

    rows.push({
      companyName,
      phone: rawPhone,
      ownershipType:
        (isExplicitHeader && ownershipIdx !== -1 ? parts[ownershipIdx] : parts[2]) ||
        'Private Limited',
      companySize: (isExplicitHeader && sizeIdx !== -1 ? parts[sizeIdx] : parts[3]) || 'Small',
      sector:
        (isExplicitHeader && sectorIdx !== -1 ? parts[sectorIdx] : parts[4])?.replace(/"/g, '') ||
        'Manufacturing',
      city: (isExplicitHeader && cityIdx !== -1 ? parts[cityIdx] : parts[6]) || 'Indore',
      district:
        (isExplicitHeader && districtIdx !== -1 ? parts[districtIdx] : parts[7]) || 'Indore',
      email: rawEmail,
      isValidPhone,
      isValidEmail,
      isValidContact,
    });
  }
  return rows;
}

export interface BulkEmployerOnboardPanelProps {
  readonly headingLevel?: 'h1' | 'h2';
}

export function BulkEmployerOnboardPanel({ headingLevel = 'h2' }: BulkEmployerOnboardPanelProps) {
  const t = useTranslations('BulkOnboard');
  const invite = useTranslations('InstitutionWorkspace');
  const [sourceName, setSourceName] = useState('');
  const [rosterFile, setRosterFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<{ file: File; text: string } | null>(null);
  const [csvText, setCsvText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [batchResult, setBatchResult] = useState<{
    readonly batchId: string;
    readonly totalRows: number;
    readonly source: string;
    readonly createdAt: string;
  } | null>(null);
  const batchId = batchResult?.batchId;
  const [batchStatus, setBatchStatus] = useState('queued');
  const [quote, setQuote] = useState<InvitePreview | null>(null);
  const [waveStatus, setWaveStatus] = useState<'idle' | 'pending' | 'queued' | 'error'>('idle');

  useEffect(() => {
    if (!batchId) return;
    const controller = new AbortController();
    const { signal } = controller;
    let timer: ReturnType<typeof setTimeout>;
    async function poll(id: string) {
      try {
        const batch = await pollBatchStatus(id, signal);
        if (signal.aborted) return;
        if (!batch) {
          setBatchStatus('unavailable');
          return;
        }
        setBatchStatus(batch.status);
        if (batch.status === 'completed') {
          const preview = await previewInviteWave(id, 10_000, { upTo: true, signal });
          if (!signal.aborted) setQuote(preview);
        } else if (batch.status !== 'failed' && batch.status !== 'cancelled') {
          timer = setTimeout(() => void poll(id), 2_000);
        }
      } catch {
        if (!signal.aborted) setBatchStatus('unavailable');
      }
    }
    void poll(batchId);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [batchId]);

  const scheduleWave = async () => {
    if (!batchId || !quote?.waveSize || waveStatus === 'pending' || waveStatus === 'queued') return;
    setWaveStatus('pending');
    try {
      await queueInviteWave(batchId, quote);
      setWaveStatus('queued');
    } catch {
      setWaveStatus('error');
    }
  };

  const previewText = rosterFile
    ? filePreview?.file === rosterFile
      ? filePreview.text
      : ''
    : csvText;
  const parsedRows = parseCompanyRows(previewText);
  const validCount = parsedRows.filter((r) => r.isValidContact).length;
  const invalidCount = parsedRows.length - validCount;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.currentTarget.files?.[0];
    if (!file) return;
    setRosterFile(file);
    setCsvText('');
    setFilePreview(null);
    setErrorMessage('');
    e.currentTarget.value = '';
    if (/\.csv$/i.test(file.name) && file.size <= 256 * 1024) {
      void file
        .text()
        .then((text) => setFilePreview({ file, text }))
        .catch(() => {});
    }
  };

  const hasRoster = Boolean(rosterFile) || parsedRows.length > 0;

  const handleSubmitBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceName.trim() || !hasRoster || isSubmitting || waveStatus === 'pending') return;
    setIsSubmitting(true);
    setErrorMessage('');
    setBatchResult(null);
    setBatchStatus('queued');
    setQuote(null);
    setWaveStatus('idle');

    try {
      const file = rosterFile ?? new File([csvText], 'roster.csv', { type: 'text/csv' });
      const result = await uploadBulkRoster(sourceName, 'employer', file);
      setBatchResult({
        batchId: result.id,
        totalRows: result.totalRows,
        source: result.source,
        createdAt: new Date().toLocaleTimeString(),
      });
      setRosterFile(null);
      setFilePreview(null);
      setCsvText('');
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      setErrorMessage(
        code === 'BULK_AADHAAR_UNSUPPORTED'
          ? t('aadhaarColumnUnsupported')
          : code === 'BULK_XLSX_INVALID' || code === 'BULK_FILE_FORMAT'
            ? t('invalidFile')
            : t('uploadFailed'),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const HeadingTag = headingLevel;

  return (
    <div className="space-y-8">
      {/* Section Header */}
      <div className="bg-white rounded-2xl p-6 sm:p-8 border border-gray-200 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-brand-orange flex items-center gap-1.5">
              <Building2 className="w-4 h-4" />
              <span>{t('tag')}</span>
            </span>
            <HeadingTag className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight mt-1">
              {t('title')}
            </HeadingTag>
            <p className="text-xs sm:text-sm text-gray-600 mt-1 max-w-3xl leading-relaxed">
              {t('subtitle')}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            <a
              href="/templates/msme_business_onboarding_template.xlsx"
              download="msme_business_onboarding_template.xlsx"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 hover:border-gray-400 transition-colors shadow-2xs"
            >
              <Download className="w-4 h-4 text-emerald-600" />
              <span>{t('downloadExcel')}</span>
            </a>
            <a
              href="/templates/msme_business_onboarding_template.csv"
              download="msme_business_onboarding_template.csv"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 hover:border-gray-400 transition-colors shadow-2xs"
            >
              <Download className="w-4 h-4 text-blue-600" />
              <span>{t('downloadCsv')}</span>
            </a>
          </div>
        </div>
      </div>

      {/* Invariant Highlights */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-2xs flex items-start gap-3">
          <div className="p-2 bg-orange-50 text-brand-orange rounded-lg shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-gray-900">{t('inv2Title')}</h3>
            <p className="text-[11px] text-gray-500 mt-0.5 leading-relaxed">{t('inv2Desc')}</p>
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-2xs flex items-start gap-3">
          <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-gray-900">{t('inv3Title')}</h3>
            <p className="text-[11px] text-gray-500 mt-0.5 leading-relaxed">{t('inv3Desc')}</p>
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-2xs flex items-start gap-3">
          <div className="p-2 bg-blue-50 text-blue-600 rounded-lg shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-gray-900">{t('waveTitle')}</h3>
            <p className="text-[11px] text-gray-500 mt-0.5 leading-relaxed">{t('waveDesc')}</p>
          </div>
        </div>
      </div>

      {/* Error banner */}
      {errorMessage && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-2xl p-4 shadow-xs flex items-center gap-3 text-xs text-red-700"
        >
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Success Banner */}
      {batchResult && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6 shadow-xs space-y-3 animate-in fade-in">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
            <div>
              <h3 className="text-base font-bold text-emerald-950">{t('batchSuccess')}</h3>
              <p className="text-xs text-emerald-800">
                Batch ID:{' '}
                <span className="font-mono font-bold text-emerald-900">{batchResult.batchId}</span>{' '}
                · Submitted at {batchResult.createdAt}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 text-xs">
            <div className="p-3 bg-white rounded-xl border border-emerald-100">
              <span className="text-gray-500">{t('sourceLabel')}</span>
              <p className="font-bold text-gray-900 mt-0.5">{batchResult.source}</p>
            </div>
            <div className="p-3 bg-white rounded-xl border border-emerald-100">
              <span className="text-gray-500">Total Records</span>
              <p className="font-bold text-gray-900 mt-0.5 font-mono">{batchResult.totalRows}</p>
            </div>
            <div className="p-3 bg-white rounded-xl border border-emerald-100">
              <span className="text-gray-500">Initial State</span>
              <p className="font-bold text-orange-600 mt-0.5">{t('queuedNoSms')}</p>
            </div>
          </div>

          <div className="pt-2 flex items-center justify-between">
            <span className="text-xs text-emerald-900">{t('queuedDescription')}</span>
            <Button
              variant="outline"
              size="sm"
              disabled={waveStatus === 'pending'}
              onClick={() => setBatchResult(null)}
            >
              {t('uploadAnother')}
            </Button>
          </div>
          {(batchStatus === 'failed' || batchStatus === 'cancelled') && (
            <p role="alert">{invite('rosterImportFailure')}</p>
          )}
          {batchStatus === 'unavailable' && <p role="alert">{invite('wavePreviewFailed')}</p>}
          {waveStatus === 'error' && <p role="alert">{invite('waveQueueFailed')}</p>}
          {waveStatus === 'queued' && <p role="status">{invite('waveScheduleSuccess')}</p>}
          {quote && waveStatus !== 'queued' && (
            <div className="bg-white p-4 rounded-xl border border-teal-200 text-xs space-y-2">
              <h4 className="font-bold text-gray-900">{invite('waveHeading')}</h4>
              <p>{invite('maximumWaveRecipients', { count: quote.waveSize })}</p>
              <p>{invite('maximumWaveCost', { cost: quote.totalCostInr.toFixed(2) })}</p>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={scheduleWave}
                disabled={!quote.waveSize || waveStatus === 'pending' || isSubmitting}
              >
                {invite('btnDispatchWave')}
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Upload & Configuration Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 space-y-6">
          <form
            onSubmit={handleSubmitBatch}
            className="bg-white rounded-2xl p-6 border border-gray-200 shadow-xs space-y-4"
          >
            <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider">
              1. Authority Details
            </h3>

            <div>
              <label
                htmlFor="msme-bulk-source"
                className="block text-xs font-semibold text-gray-700 mb-1"
              >
                {t('sourceLabel')}
              </label>
              <input
                id="msme-bulk-source"
                type="text"
                value={sourceName}
                onChange={(e) => setSourceName(e.target.value)}
                placeholder="e.g. DIC Indore, Auto Cluster Pune"
                className="w-full px-3 py-2 text-sm rounded-xl border border-gray-300 focus:ring-2 focus:ring-brand-orange focus:outline-hidden"
                required
              />
              <p className="text-[11px] text-gray-500 mt-1">{t('sourceDesc')}</p>
            </div>

            <div className="pt-2">
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                2. {t('uploadLabel')}
              </label>
              <label className="border-2 border-dashed border-gray-300 hover:border-brand-orange rounded-2xl p-6 flex flex-col items-center justify-center text-center cursor-pointer transition-colors bg-gray-50/50 hover:bg-orange-50/20">
                <Upload className="w-8 h-8 text-gray-400 mb-2" />
                <span className="text-xs font-bold text-gray-800">{t('uploadClick')}</span>
                <span className="text-[11px] text-gray-500 mt-0.5">
                  {rosterFile?.name ?? t('uploadFormat')}
                </span>
                <input
                  type="file"
                  accept=".csv,.xlsx"
                  onChange={handleFileUpload}
                  disabled={isSubmitting}
                  className="hidden"
                />
              </label>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="md"
              className="w-full justify-center font-semibold mt-2"
              disabled={
                isSubmitting || waveStatus === 'pending' || !sourceName.trim() || !hasRoster
              }
            >
              {isSubmitting ? '...' : t('queueButton')}
            </Button>
          </form>

          {/* Assistance Card */}
          <div className="p-4 bg-orange-50/60 rounded-xl border border-orange-100 flex items-start gap-3 text-xs text-orange-950">
            <HelpCircle className="w-5 h-5 text-brand-orange shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold">{t('assistedTitle')}</p>
              <p className="text-[11px] text-orange-900 leading-relaxed">
                {t('assistedDesc')} <span className="font-semibold">support@jobsclick.live</span>.
              </p>
            </div>
          </div>
        </div>

        {/* Right Column: Spreadsheet Preview */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider">
                  {t('previewTitle')}
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  {rosterFile && !previewText ? t('filePreviewDeferred') : t('previewDesc')}
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded font-semibold">
                  {validCount} {t('valid')}
                </span>
                {invalidCount > 0 && (
                  <span className="px-2 py-0.5 bg-red-50 text-red-700 border border-red-200 rounded font-semibold">
                    {invalidCount} {t('invalid')}
                  </span>
                )}
              </div>
            </div>

            <div className="overflow-x-auto max-h-[480px] border border-gray-200 rounded-xl">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-gray-50 border-b border-gray-200 sticky top-0 z-10 text-gray-600 font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">{t('companyNameCol')}</th>
                    <th className="py-2.5 px-3">{t('emailCol')}</th>
                    <th className="py-2.5 px-3">{t('phoneCol')}</th>
                    <th className="py-2.5 px-3">{t('sectorCol')}</th>
                    <th className="py-2.5 px-3">{t('cityCol')}</th>
                    <th className="py-2.5 px-3">{t('sizeCol')}</th>
                    <th className="py-2.5 px-3 text-center">{t('statusCol')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 font-normal">
                  {parsedRows.slice(0, 20).map((row, idx) => (
                    <tr key={idx} className="hover:bg-gray-50/70">
                      <td className="py-2.5 px-3 font-medium text-gray-900 max-w-[180px] truncate">
                        {row.companyName}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-gray-700">{row.email || '—'}</td>
                      <td className="py-2.5 px-3 font-mono text-gray-700">{row.phone || '—'}</td>
                      <td className="py-2.5 px-3 text-gray-600">{row.sector}</td>
                      <td className="py-2.5 px-3 text-gray-600">{row.city}</td>
                      <td className="py-2.5 px-3 text-gray-600">{row.companySize}</td>
                      <td className="py-2.5 px-3 text-center">
                        {row.isValidContact ? (
                          <span
                            className="inline-flex items-center text-emerald-600"
                            title="Valid email or mobile number"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </span>
                        ) : (
                          <span
                            className="inline-flex items-center text-red-500"
                            title="Invalid contact (requires email or 10-digit Indian mobile)"
                          >
                            <AlertCircle className="w-4 h-4" />
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <details className="text-xs text-gray-500 pt-2">
              <summary className="font-semibold text-gray-700 cursor-pointer hover:text-brand-orange">
                View or Edit Raw CSV Text
              </summary>
              <div className="mt-2">
                <textarea
                  rows={6}
                  value={csvText}
                  onChange={(e) => {
                    setCsvText(e.target.value);
                    setRosterFile(null);
                    setFilePreview(null);
                  }}
                  disabled={isSubmitting}
                  className="w-full p-2.5 font-mono text-xs border border-gray-300 rounded-xl focus:ring-2 focus:ring-brand-orange focus:outline-hidden bg-gray-50"
                />
              </div>
            </details>
          </div>
        </div>
      </div>
    </div>
  );
}
