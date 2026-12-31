'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type {
  LocationDistrict,
  LocationPincodeResponse,
  LocationState,
  LocationSubmissionEntityType,
} from '@indian-job-portal/validation';

const NOT_LISTED_VALUE = '__other__';

export interface StateDistrictSelection {
  readonly stateCode: number | null;
  readonly districtId: string | null;
  readonly stateName: string;
  readonly districtName: string;
  readonly pincode?: string;
}

export interface StateDistrictPickerProps {
  readonly stateCode: number | null;
  readonly districtId: string | null;
  readonly stateName: string;
  readonly districtName: string;
  readonly pincode?: string;
  readonly showPincode?: boolean;
  readonly required?: boolean;
  readonly onChange: (next: StateDistrictSelection) => void;
  readonly entityType?: LocationSubmissionEntityType;
  readonly initialStates?: readonly LocationState[];
  readonly initialDistricts?: readonly LocationDistrict[];
}

export function getLocalizedLocationName(
  item: { readonly nameEn: string; readonly nameHi?: string | null },
  locale: string,
): string {
  if (locale === 'hi' && item.nameHi && item.nameHi.trim().length > 0) {
    return item.nameHi;
  }
  return item.nameEn;
}

export function applyPincodeLookupResult(
  current: StateDistrictSelection,
  lookup: LocationPincodeResponse,
  locale: string,
  hasUserSelection: boolean,
): {
  next: StateDistrictSelection;
  status: 'ambiguous' | 'suggested' | 'preserved';
} {
  if (hasUserSelection) {
    return { next: current, status: lookup.ambiguous ? 'ambiguous' : 'preserved' };
  }

  if (lookup.ambiguous || !lookup.districtId || !lookup.district) {
    return {
      next: {
        ...current,
        districtId: null,
      },
      status: 'ambiguous',
    };
  }

  return {
    next: {
      ...current,
      stateCode: lookup.stateCode,
      districtId: lookup.districtId,
      stateName: lookup.state ? getLocalizedLocationName(lookup.state, locale) : current.stateName,
      districtName: getLocalizedLocationName(lookup.district, locale),
    },
    status: 'suggested',
  };
}

const controlClass =
  'min-h-12 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 transition-colors placeholder:text-slate-400 hover:border-slate-300 focus-visible:border-[#C2410C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/20';

export function StateDistrictPicker({
  stateCode,
  districtId,
  stateName = '',
  districtName = '',
  pincode = '',
  showPincode = true,
  required = false,
  onChange,
  entityType,
  initialStates,
  initialDistricts,
}: StateDistrictPickerProps) {
  const locale = useLocale();
  const t = useTranslations('LocationPicker');
  const baseId = useId();
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

  const [states, setStates] = useState<readonly LocationState[]>(initialStates ?? []);
  const [districts, setDistricts] = useState<readonly LocationDistrict[]>(initialDistricts ?? []);
  const [customStateMode, setCustomStateMode] = useState(
    stateCode === null && stateName.trim().length > 0,
  );
  const [customDistrictMode, setCustomDistrictMode] = useState(
    districtId === null && districtName.trim().length > 0,
  );
  const [attempt, setAttempt] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const [pinStatus, setPinStatus] = useState<'idle' | 'checking' | 'ambiguous' | 'suggested' | 'not-found'>('idle');
  const [pinSummary, setPinSummary] = useState<{ district: string; state: string } | null>(null);
  const [isLoadingDistricts, setIsLoadingDistricts] = useState(false);
  const [submissionStatus, setSubmissionStatus] = useState<'idle' | 'submitting' | 'submitted' | 'matched' | 'error'>('idle');

  const hasUserSelectionRef = useRef(stateCode !== null || districtId !== null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const latestSelectionRef = useRef<StateDistrictSelection>({
    stateCode,
    districtId,
    stateName,
    districtName,
    pincode,
  });
  latestSelectionRef.current = { stateCode, districtId, stateName, districtName, pincode };

  useEffect(() => {
    if (initialStates && initialStates.length > 0) return;
    const controller = new AbortController();
    fetch(`${apiUrl}/locations/states`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('STATES_LOAD_FAILED'))))
      .then((data: { states?: LocationState[] }) => {
        if (controller.signal.aborted) return;
        if (!Array.isArray(data.states) || !data.states.length) throw new Error('LOCATION_LIST_EMPTY');
        setStates(data.states);
        setLoadFailed(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadFailed(true);
      });
    return () => {
      controller.abort();
    };
  }, [attempt, apiUrl, initialStates]);

  useEffect(() => {
    if (stateCode === null) {
      setIsLoadingDistricts(false);
      if (!initialDistricts) setDistricts([]);
      return;
    }
    if (initialDistricts && initialDistricts.length > 0 && initialDistricts.every((d) => d.stateCode === stateCode)) {
      setIsLoadingDistricts(false);
      setDistricts(initialDistricts);
      return;
    }
    const controller = new AbortController();
    setDistricts([]);
    setIsLoadingDistricts(true);
    fetch(`${apiUrl}/locations/districts?state=${encodeURIComponent(String(stateCode))}`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('DISTRICTS_LOAD_FAILED'))))
      .then((data: { districts?: LocationDistrict[] }) => {
        if (controller.signal.aborted) return;
        if (!Array.isArray(data.districts) || !data.districts.length) throw new Error('LOCATION_LIST_EMPTY');
        setDistricts(data.districts);
        setLoadFailed(false);
        setIsLoadingDistricts(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setLoadFailed(true);
          setIsLoadingDistricts(false);
        }
      });
    return () => {
      controller.abort();
    };
  }, [attempt, apiUrl, initialDistricts, stateCode]);

  const lastResolvedPinRef = useRef<string>('');
  useEffect(() => {
    if (!showPincode) return;
    const clean = pincode.trim();
    if (!/^[1-9]\d{5}$/.test(clean)) {
      setPinStatus('idle');
      setPinSummary(null);
      lastResolvedPinRef.current = '';
      return;
    }
    if (clean === lastResolvedPinRef.current) return;

    const controller = new AbortController();
    setPinStatus('checking');
    fetch(`${apiUrl}/locations/pincode/${clean}`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
      .then(async (res) => {
        if (res.status === 404) {
          if (!controller.signal.aborted) {
            lastResolvedPinRef.current = clean;
            setPinStatus('not-found');
            setPinSummary(null);
          }
          return;
        }
        if (!res.ok) throw new Error('PIN_LOOKUP_FAILED');
        const lookup = (await res.json()) as LocationPincodeResponse;
        if (controller.signal.aborted) return;

        lastResolvedPinRef.current = clean;
        const applied = applyPincodeLookupResult(
          latestSelectionRef.current,
          lookup,
          locale,
          hasUserSelectionRef.current,
        );
        if (applied.status === 'suggested') {
          setCustomStateMode(false);
          setCustomDistrictMode(false);
          setPinStatus('suggested');
          setPinSummary({
            district: applied.next.districtName,
            state: applied.next.stateName,
          });
          onChangeRef.current(applied.next);
        } else if (applied.status === 'ambiguous') {
          setPinStatus('ambiguous');
          setPinSummary(null);
          if (!hasUserSelectionRef.current) {
            onChangeRef.current(applied.next);
          }
        } else {
          setPinStatus('idle');
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setPinStatus('idle');
        }
      });

    return () => {
      controller.abort();
    };
  }, [apiUrl, locale, pincode, showPincode]);

  const stateSelectValue = customStateMode
    ? NOT_LISTED_VALUE
    : stateCode !== null
      ? String(stateCode)
      : '';

  const districtSelectValue = customDistrictMode || customStateMode
    ? NOT_LISTED_VALUE
    : districtId ?? '';

  const handleStateSelect = (value: string) => {
    hasUserSelectionRef.current = true;
    if (value === NOT_LISTED_VALUE) {
      setCustomStateMode(true);
      setCustomDistrictMode(true);
      onChange({
        stateCode: null,
        districtId: null,
        stateName: '',
        districtName: '',
        ...(showPincode ? { pincode } : {}),
      });
      return;
    }

    setCustomStateMode(false);
    setCustomDistrictMode(false);
    if (!value) {
      onChange({
        stateCode: null,
        districtId: null,
        stateName: '',
        districtName: '',
        ...(showPincode ? { pincode } : {}),
      });
      return;
    }

    const code = Number(value);
    const chosen = states.find((s) => s.lgdCode === code);
    onChange({
      stateCode: code,
      districtId: null,
      stateName: chosen ? getLocalizedLocationName(chosen, locale) : '',
      districtName: '',
      ...(showPincode ? { pincode } : {}),
    });
  };

  const handleDistrictSelect = (value: string) => {
    hasUserSelectionRef.current = true;
    if (value === NOT_LISTED_VALUE) {
      setCustomDistrictMode(true);
      onChange({
        stateCode,
        districtId: null,
        stateName,
        districtName: '',
        ...(showPincode ? { pincode } : {}),
      });
      return;
    }

    setCustomDistrictMode(false);
    if (!value) {
      onChange({
        stateCode,
        districtId: null,
        stateName,
        districtName: '',
        ...(showPincode ? { pincode } : {}),
      });
      return;
    }

    const chosen = districts.find((d) => d.id === value);
    onChange({
      stateCode,
      districtId: value,
      stateName,
      districtName: chosen ? getLocalizedLocationName(chosen, locale) : '',
      ...(showPincode ? { pincode } : {}),
    });
  };

  const handleSubmitCustomLocation = async () => {
    if (!entityType) return;
    const trimmedState = stateName.trim();
    const trimmedDistrict = districtName.trim();
    if (!trimmedDistrict && (!customStateMode || !trimmedState)) return;
    setSubmissionStatus('submitting');
    try {
      const res = await fetch('/api/bff/locations/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          ...(customStateMode ? { customStateName: trimmedState || null } : { stateCode }),
          ...(trimmedDistrict ? { customDistrictName: trimmedDistrict } : {}),
          ...(showPincode && /^[1-9]\d{5}$/.test(pincode.trim()) ? { pincode: pincode.trim() } : {}),
          entityType,
        }),
      });
      if (!res.ok) {
        setSubmissionStatus('error');
        return;
      }
      const data = (await res.json()) as {
        status?: 'submitted' | 'matched_canonical';
        stateCode?: number | null;
        districtId?: string | null;
      };
      if (data.status === 'matched_canonical') {
        setSubmissionStatus('matched');
        if (data.districtId) {
          setCustomDistrictMode(false);
          setCustomStateMode(false);
          onChange({
            stateCode: data.stateCode ?? stateCode,
            districtId: data.districtId,
            stateName,
            districtName: trimmedDistrict,
            ...(showPincode ? { pincode } : {}),
          });
        }
        return;
      }
      setSubmissionStatus('submitted');
    } catch {
      setSubmissionStatus('error');
    }
  };

  return (
    <div className="space-y-3 sm:col-span-3">
      <div className={`grid grid-cols-1 gap-4 ${showPincode ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
        {showPincode && (
          <div>
            <label htmlFor={`${baseId}-pincode`} className="mb-1.5 block text-xs font-semibold text-slate-700">
              {t('pincodeLabel')}
            </label>
            <input
              id={`${baseId}-pincode`}
              autoComplete="postal-code"
              inputMode="numeric"
              type="text"
              maxLength={6}
              placeholder={t('pincodePlaceholder')}
              value={pincode}
              onChange={(e) => {
                onChange({
                  stateCode,
                  districtId,
                  stateName,
                  districtName,
                  pincode: e.target.value.replace(/\D/g, '').slice(0, 6),
                });
              }}
              className={`${controlClass} font-mono tabular-nums`}
            />
          </div>
        )}

        <div>
          <label htmlFor={`${baseId}-state`} className="mb-1.5 block text-xs font-semibold text-slate-700">
            {t('stateLabel')} {required && <span className="text-red-600">*</span>}
          </label>
          <select
            id={`${baseId}-state`}
            value={stateSelectValue}
            onChange={(e) => handleStateSelect(e.target.value)}
            className={controlClass}
            required={required && !customStateMode}
          >
            <option value="">{t('selectState')}</option>
            {states.map((s) => (
              <option key={s.lgdCode} value={String(s.lgdCode)}>
                {getLocalizedLocationName(s, locale)}
              </option>
            ))}
            <option value={NOT_LISTED_VALUE}>{t('notListed')}</option>
          </select>
        </div>

        <div>
          <label htmlFor={`${baseId}-district`} className="mb-1.5 block text-xs font-semibold text-slate-700">
            {t('districtLabel')} {required && <span className="text-red-600">*</span>}
          </label>
          <select
            id={`${baseId}-district`}
            value={districtSelectValue}
            onChange={(e) => handleDistrictSelect(e.target.value)}
            disabled={isLoadingDistricts || (!customStateMode && stateCode === null && !customDistrictMode)}
            className={`${controlClass} disabled:bg-slate-50 disabled:text-slate-400`}
            required={required && !customDistrictMode && !customStateMode}
          >
            <option value="">{t('selectDistrict')}</option>
            {districts.map((d) => (
              <option key={d.id} value={d.id}>
                {getLocalizedLocationName(d, locale)}
              </option>
            ))}
            <option value={NOT_LISTED_VALUE}>{t('notListed')}</option>
          </select>
        </div>
      </div>

      {(customStateMode || customDistrictMode) && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {customStateMode && (
              <div>
                <label htmlFor={`${baseId}-custom-state`} className="mb-1.5 block text-xs font-semibold text-slate-700">
                  {t('customStateLabel')} {required && <span className="text-red-600">*</span>}
                </label>
                <input
                  id={`${baseId}-custom-state`}
                  autoComplete="address-level1"
                  type="text"
                  maxLength={80}
                  value={stateName}
                  onChange={(e) => {
                    hasUserSelectionRef.current = true;
                    setSubmissionStatus('idle');
                    onChange({
                      stateCode: null,
                      districtId: null,
                      stateName: e.target.value,
                      districtName,
                      ...(showPincode ? { pincode } : {}),
                    });
                  }}
                  className={controlClass}
                  required={required}
                />
              </div>
            )}

            <div>
              <label htmlFor={`${baseId}-custom-district`} className="mb-1.5 block text-xs font-semibold text-slate-700">
                {t('customDistrictLabel')} {required && <span className="text-red-600">*</span>}
              </label>
              <input
                id={`${baseId}-custom-district`}
                autoComplete="address-level3"
                type="text"
                maxLength={80}
                value={districtName}
                onChange={(e) => {
                  hasUserSelectionRef.current = true;
                  setSubmissionStatus('idle');
                  onChange({
                    stateCode,
                    districtId: null,
                    stateName,
                    districtName: e.target.value,
                    ...(showPincode ? { pincode } : {}),
                  });
                }}
                className={controlClass}
                required={required}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-sm text-gray-text">
            <p role="status">{t('customLocationPendingReview')}</p>
            {entityType &&
              (districtName.trim().length >= 2 || (customStateMode && stateName.trim().length >= 2)) && (
                <button
                  type="button"
                  disabled={submissionStatus === 'submitting' || submissionStatus === 'submitted'}
                  onClick={handleSubmitCustomLocation}
                  className="min-h-11 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/20"
                >
                  {submissionStatus === 'submitting' ? t('submittingForReview') : t('submitForReview')}
                </button>
              )}
            {submissionStatus === 'submitted' && (
              <span role="status" className="text-emerald-700">{t('submittedForReview')}</span>
            )}
            {submissionStatus === 'matched' && (
              <span role="status" className="text-emerald-700">{t('matchedOfficialLocation')}</span>
            )}
            {submissionStatus === 'error' && (
              <span role="status" className="text-amber-800">{t('submitForReviewError')}</span>
            )}
          </div>
        </div>
      )}

      {loadFailed && (
        <p role="status" className="text-sm text-gray-text">
          {t('loadError')} <button type="button" className="min-h-11 underline" onClick={() => setAttempt(n => n + 1)}>{t('retry')}</button>
        </p>
      )}

      {showPincode && pinStatus === 'checking' && (
        <p role="status" className="text-sm text-gray-text">
          {t('pincodeChecking')}
        </p>
      )}
      {showPincode && pinStatus === 'ambiguous' && (
        <p role="status" className="text-sm text-amber-800">
          {t('pincodeAmbiguous')}
        </p>
      )}
      {showPincode && pinStatus === 'suggested' && pinSummary && (
        <p role="status" className="text-sm text-gray-text">
          {t('pincodeSuggested', pinSummary)}
        </p>
      )}
      {showPincode && pinStatus === 'not-found' && (
        <p role="status" className="text-sm text-gray-text">
          {t('pincodeNotFound')}
        </p>
      )}
    </div>
  );
}
