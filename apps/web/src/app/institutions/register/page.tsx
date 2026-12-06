'use client';

import React, { useState, type FormEvent, type InputHTMLAttributes } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Turnstile } from '@marsidev/react-turnstile';
import { institutionTypeSchema, OTP_TURNSTILE_ACTIONS } from '@indian-job-portal/validation';
import { useAppContext } from '@/context/AppContext';

const consentVersion = 'v1.2-2026-10';
const steps = ['mobile', 'email', 'onboarding', 'profile'] as const;
type Step = typeof steps[number];
const control = 'min-h-11 w-full rounded-lg border border-surface-border px-3 py-2 text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-orange';

export default function InstitutionRegistrationPage() {
  const t = useTranslations('InstitutionRegistration');
  const auth = useTranslations('Auth');
  const locale = useLocale();
  const prefix = locale === 'hi' ? '/hi' : '';
  const loginUrl = `${prefix}/workspace?signIn=institution`;
  const router = useRouter();
  const { refreshSession } = useAppContext();
  const [step, setStep] = useState<Step>('mobile');
  const [token, setToken] = useState('');
  const [contact, setContact] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [challenge, setChallenge] = useState('');
  const [generation, setGeneration] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isContact = step === 'mobile' || step === 'email';
  const needsChallenge = isContact && !codeSent;
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const contactKey = step === 'mobile' ? 'phone' : 'email';
    let endpoint: string = step;
    let payload: Record<string, unknown> = { ...fields, token };
    if (isContact) {
      endpoint = `${step}/${codeSent ? 'verify' : 'send'}`;
      payload = step === 'mobile' ? {} : { token };
      payload[contactKey] = codeSent ? contact : fields[contactKey];
      if (codeSent) {
        payload.code = fields.code;
        if (step === 'mobile') payload.consentVersion = consentVersion;
      } else {
        payload.turnstileToken = challenge;
        payload.language = locale === 'hi' ? 'hi' : 'en';
      }
    } else if (!payload.logoUrl) {
      delete payload.logoUrl;
    }
    setBusy(true);
    setError('');
    try {
      const api = process.env.NEXT_PUBLIC_API_URL;
      if (!api) throw new Error('REGISTRATION_UNAVAILABLE');
      const response = await fetch(`${api.replace(/\/$/, '')}/auth/institution/register/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) {
        const code = data.code ?? data.message;
        if (code === 'REGISTRATION_SESSION_EXPIRED') {
          setStep('mobile');
          setToken('');
          setCodeSent(false);
          setContact('');
          setError(t('expired'));
        } else {
          setError(code === 'REGISTRATION_CONTACT_IN_USE' ? t('contactInUse')
            : response.status === 429 ? t('rateLimit')
            : code === 'OTP_CHALLENGE_FAILED' ? t(needsChallenge ? 'securityFailed' : 'invalidCode')
            : code === 'REGISTRATION_INVALID_INPUT' ? t('invalidInput') : t('requestFailed'));
        }
        return;
      }
      if (needsChallenge) {
        setContact(String(fields[contactKey]));
        setCodeSent(true);
      } else if (step === 'profile') {
        const session = await fetch('/api/auth/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: data.accessToken }),
        }).catch(() => null);
        router.replace(session?.ok && await refreshSession() ? `${prefix}/workspace` : loginUrl);
      } else {
        if (step === 'mobile') setToken(data.token);
        setStep(data.step);
        setCodeSent(false);
        setContact('');
      }
    } catch {
      setError(t('requestFailed'));
    } finally {
      if (needsChallenge) {
        setChallenge('');
        setGeneration((current) => current + 1);
      }
      setBusy(false);
    }
  }

  function field(name: string, props: InputHTMLAttributes<HTMLInputElement> = {}) {
    return <label className="grid gap-1.5 text-sm font-medium">
      {t(`fields.${name}`)}
      <input name={name} className={control} required {...props} />
    </label>;
  }

  return (
    <main className="mx-auto max-w-xl px-4 py-10 sm:py-16">
      <Link href={`${prefix}/institutions`} className="text-sm font-semibold text-brand-orange underline">{t('directory')}</Link>
      <h1 className="mt-3 text-3xl font-bold text-charcoal-dark">{t('title')}</h1>
      <p className="mt-2 text-sm text-charcoal">{t('intro')}</p>
      <div className="mt-6 rounded-2xl border border-surface-border bg-white p-5 shadow-card sm:p-8">
        <ol aria-label={t('progress')} className="mb-6 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          {steps.map((item) => <li key={item} aria-current={step === item ? 'step' : undefined}
            className={step === item ? 'rounded-lg bg-brand-orange-subtle px-2 py-1 font-semibold' : 'px-2 py-1'}>
            {t(`steps.${item}`)}
          </li>)}
        </ol>
        <h2 className="mb-4 text-xl font-semibold text-charcoal-dark">{t(`headings.${step}`)}</h2>
        {codeSent && <p className="mb-4 break-words text-sm">{t(step === 'mobile' ? 'smsSent' : 'emailSent', { contact })}</p>}
        <form key={`${step}-${codeSent}`} onSubmit={submit} className="grid gap-4">
          {needsChallenge && step === 'mobile' && <>
            {field('phone', { type: 'tel', autoComplete: 'tel-national', maxLength: 15, defaultValue: contact })}
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" required className="mt-1 accent-brand-orange" />
              <span>{auth('consentIntro')}{' '}
                <Link href={`${prefix}/privacy`} target="_blank" rel="noopener noreferrer" className="text-brand-orange underline">
                  {auth('consentLink', { version: consentVersion })}
                </Link>{' '}{t('verifyContactsConsent')}</span>
            </label>
          </>}
          {needsChallenge && step === 'email' && field('email', { type: 'email', autoComplete: 'email', maxLength: 254, defaultValue: contact })}
          {needsChallenge && (siteKey ? (
            <Turnstile key={generation} siteKey={siteKey} onSuccess={setChallenge}
              onExpire={() => setChallenge('')} onError={() => setChallenge('')}
              options={{ action: step === 'mobile' ? OTP_TURNSTILE_ACTIONS.institutionRegistrationMobile
                : OTP_TURNSTILE_ACTIONS.institutionRegistrationEmail, theme: 'light', size: 'flexible' }} />
          ) : <p role="alert" className="text-sm text-red-700">{t('securityUnavailable')}</p>)}
          {codeSent && field('code', { inputMode: 'numeric', autoComplete: 'one-time-code', pattern: '[0-9]{6}', maxLength: 6 })}
          {step === 'onboarding' && <>
            {field('institutionName', { minLength: 2, maxLength: 255, autoComplete: 'organization' })}
            <label className="grid gap-1.5 text-sm font-medium">
              {t('fields.institutionType')}
              <select name="institutionType" required defaultValue="" className={control}>
                <option value="" disabled>{t('selectType')}</option>
                {institutionTypeSchema.options.map((type) => <option key={type} value={type}>{t(`types.${type}`)}</option>)}
              </select>
            </label>
            {field('affiliation', { minLength: 2, maxLength: 255 })}
            {field('contactPerson', { minLength: 2, maxLength: 255, autoComplete: 'name' })}
          </>}
          {step === 'profile' && <>
            {field('address', { minLength: 5, maxLength: 1000, autoComplete: 'street-address' })}
            {field('city', { maxLength: 100, autoComplete: 'address-level2' })}
            {field('state', { maxLength: 100, autoComplete: 'address-level1' })}
            {field('pincode', { inputMode: 'numeric', pattern: '[1-9][0-9]{5}', maxLength: 6, autoComplete: 'postal-code' })}
            {field('logoUrl', { type: 'url', maxLength: 1000, pattern: 'https://.+', required: false })}
          </>}
          {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
          <button type="submit" disabled={busy || (needsChallenge && !challenge)}
            className="min-h-11 rounded-xl bg-brand-orange px-4 py-2 font-semibold text-white disabled:opacity-50">
            {t(busy ? 'working' : needsChallenge ? 'sendCode' : codeSent ? 'verifyCode' : step === 'profile' ? 'openWorkspace' : 'continue')}
          </button>
          {codeSent && <button type="button" disabled={busy} className="min-h-11 text-sm font-semibold text-brand-orange underline"
            onClick={() => { setCodeSent(false); setError(''); }}>
            {t('changeOrResend')}
          </button>}
        </form>
      </div>
      <Link href={loginUrl} className="mt-5 inline-block text-sm font-semibold text-brand-orange underline">{t('existingAccount')}</Link>
    </main>
  );
}
