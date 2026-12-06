'use client';

import React, { useEffect, useRef, useState, type FormEvent, type InputHTMLAttributes } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Turnstile } from '@marsidev/react-turnstile';
import { ArrowLeft, ArrowRight, GraduationCap, Loader2, Mail } from 'lucide-react';
import { institutionTypeSchema, OTP_TURNSTILE_ACTIONS } from '@indian-job-portal/validation';
import { Footer } from '@/components/layout/Footer';
import { Navbar } from '@/components/layout/Navbar';
import { useAppContext } from '@/context/AppContext';
import { isStaging } from '@/lib/client-env';
import { registrationErrorKey } from './registration-error';

const consentVersion = 'v1.2-2026-10';
const steps = ['email', 'onboarding', 'profile'] as const;
type Step = typeof steps[number];
const control = 'min-h-12 w-full rounded-xl border border-surface-border bg-white px-3.5 py-2.5 text-base text-charcoal-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-orange';

export default function InstitutionRegistrationPage() {
  const t = useTranslations('InstitutionRegistration');
  const auth = useTranslations('Auth');
  const locale = useLocale();
  const prefix = locale === 'hi' ? '/hi' : '';
  const loginUrl = `${prefix}/workspace?signIn=institution`;
  const router = useRouter();
  const { refreshSession } = useAppContext();
  const [step, setStep] = useState<Step>('email');
  const [token, setToken] = useState('');
  const [contact, setContact] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [challenge, setChallenge] = useState('');
  const [generation, setGeneration] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [consent, setConsent] = useState(false);
  const [compactChallenge, setCompactChallenge] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const screen = `${step}-${codeSent}`;
  const priorScreen = useRef(screen);
  const needsChallenge = step === 'email' && !codeSent;
  const currentStep = steps.indexOf(step) + 1;
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

  useEffect(() => {
    if (!siteKey) return;
    const smallScreen = window.matchMedia('(max-width: 399px)');
    const updateSize = () => setCompactChallenge(smallScreen.matches);
    updateSize();
    smallScreen.addEventListener('change', updateSize);
    return () => smallScreen.removeEventListener('change', updateSize);
  }, [siteKey]);

  useEffect(() => {
    if (priorScreen.current === screen) return;
    priorScreen.current = screen;
    heading.current?.focus();
  }, [screen]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || (needsChallenge && (!challenge || !consent))) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    let endpoint: string = step;
    let payload: Record<string, unknown> = { ...fields, token };
    if (step === 'email') {
      endpoint = codeSent ? 'email/verify' : 'email/send';
      payload = codeSent
        ? { email: contact, code: fields.code, consentVersion }
        : { email: fields.email, turnstileToken: challenge, language: locale === 'hi' ? 'hi' : 'en' };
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
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        const code = data?.code ?? data?.message;
        if (code === 'REGISTRATION_SESSION_EXPIRED') {
          setStep('email');
          setToken('');
          setCodeSent(false);
          setContact('');
          setError(t('expired'));
        } else {
          setError(t(registrationErrorKey(response.status, code, needsChallenge, isStaging())));
        }
        return;
      }
      if (needsChallenge) {
        setContact(String(fields.email));
        setCodeSent(true);
      } else if (step === 'profile') {
        const session = await fetch('/api/auth/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: data.accessToken }),
        }).catch(() => null);
        router.replace(session?.ok && await refreshSession() ? `${prefix}/workspace` : loginUrl);
      } else {
        if (step === 'email') setToken(data.token);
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
    <>
      <Navbar />
      <main className="flex-1 bg-gradient-to-b from-brand-orange-subtle/50 to-gray-soft">
        <div className="mx-auto w-full max-w-5xl px-4 pb-8 pt-5 sm:px-8 sm:pb-12 sm:pt-8">
          <Link href={`${prefix}/institutions`} className="inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-semibold text-brand-orange underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />{t('directory')}
          </Link>
          <div className="mt-3 grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start lg:gap-12">
            <div className="min-w-0 lg:pt-7">
              <GraduationCap aria-hidden="true" className="mb-4 hidden h-12 w-12 rounded-xl bg-brand-orange-subtle p-2.5 text-brand-orange lg:block" />
              <h1 className="text-3xl font-bold tracking-tight text-charcoal-dark sm:text-4xl">{t('title')}</h1>
              <p className="mt-2 max-w-sm text-sm leading-relaxed text-gray-text sm:text-base">{t('intro')}</p>
            </div>
            <section aria-labelledby="registration-step-heading" className="min-w-0 overflow-hidden rounded-2xl border border-surface-border bg-white p-5 shadow-card sm:p-8">
              <p className="mb-2 text-sm font-semibold text-brand-orange" role="status">
                {t('stepCounter', { current: currentStep, total: steps.length })}
              </p>
              <div aria-hidden="true" className="mb-5 grid grid-cols-3 gap-1.5">
                {steps.map((item, index) => <span key={item} className={`h-1 rounded-full ${index < currentStep ? 'bg-brand-orange' : 'bg-gray-200'}`} />)}
              </div>
              <h2 ref={heading} id="registration-step-heading" tabIndex={-1} className="mb-4 text-xl font-semibold text-charcoal-dark sm:text-2xl">
                {t(codeSent ? 'verifyCode' : `headings.${step}`)}
              </h2>
              {codeSent && <p className="mb-4 flex items-start gap-2 rounded-xl bg-brand-orange-subtle px-3 py-2.5 text-sm text-charcoal">
                <Mail aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-brand-orange" />
                <span className="min-w-0 break-words">{t('emailSent', { contact })}</span>
              </p>}
              <form key={screen} onSubmit={submit} aria-busy={busy} className="grid gap-4">
                {needsChallenge && <>
                  {field('email', { type: 'email', autoComplete: 'email', maxLength: 254, defaultValue: contact, placeholder: 'you@college.edu.in' })}
                  <label className="flex items-start gap-3 rounded-xl bg-gray-soft/60 p-3 text-sm leading-relaxed text-gray-text">
                    <input type="checkbox" required checked={consent} onChange={(event) => setConsent(event.target.checked)}
                      className="mt-1 h-4 w-4 shrink-0 accent-brand-orange" />
                    <span>{auth('consentIntro')}{' '}
                      <Link href={`${prefix}/privacy`} target="_blank" rel="noopener noreferrer" className="text-brand-orange underline">
                        {auth('consentLink', { version: consentVersion })}
                      </Link>{' '}{t('verifyEmailConsent')}</span>
                  </label>
                </>}
                {needsChallenge && (siteKey ? (
                  <Turnstile key={generation} siteKey={siteKey} onSuccess={setChallenge}
                    onExpire={() => setChallenge('')} onError={() => setChallenge('')}
                    options={{ action: OTP_TURNSTILE_ACTIONS.institutionRegistrationEmail, theme: 'light', size: compactChallenge ? 'compact' : 'flexible' }} />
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
                {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm font-medium text-red-800">{error}</p>}
                <button type="submit" disabled={busy || (needsChallenge && (!challenge || !consent))}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand-orange px-4 py-2.5 font-semibold text-white hover:bg-brand-orange-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50">
                  {busy && <Loader2 aria-hidden="true" className="h-4 w-4 motion-safe:animate-spin" />}
                  {t(busy ? 'working' : needsChallenge ? 'sendCode' : codeSent ? 'verifyCode' : step === 'profile' ? 'openWorkspace' : 'continue')}
                  {!busy && <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />}
                </button>
                {codeSent && <button type="button" disabled={busy} className="min-h-11 text-sm font-semibold text-brand-orange underline"
                  onClick={() => { setCodeSent(false); setError(''); }}>
                  {t('changeOrResend')}
                </button>}
              </form>
              <div className="mt-4 border-t border-surface-border pt-2 text-center">
                <Link href={loginUrl} className="inline-flex min-h-11 items-center rounded-md text-sm font-semibold text-brand-orange underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">{t('existingAccount')}</Link>
              </div>
            </section>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
