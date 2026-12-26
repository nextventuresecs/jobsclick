'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Turnstile } from '@marsidev/react-turnstile';
import { OTP_TURNSTILE_ACTIONS } from '@indian-job-portal/validation';
import { useAppContext } from '@/context/AppContext';

type Step = 'mobile' | 'mobileCode' | 'email' | 'emailCode' | 'evidence' | 'complete';

export default function InstitutionRegistrationPage() {
  const t = useTranslations('InstitutionRegistration');
  const router = useRouter();
  const language = useLocale() === 'hi' ? 'hi' : 'en';
  const localePrefix = language === 'hi' ? '/hi' : '';
  const { refreshSession } = useAppContext();
  const [step, setStep] = useState<Step>('mobile');
  const [institutionName, setInstitutionName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [challenge, setChallenge] = useState('');
  const [challengeVersion, setChallengeVersion] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const [invitation, setInvitation] = useState<string | null>(null);
  const [kind, setKind] = useState<'admin' | 'member'>('admin');
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const needsChallenge = step === 'mobile' || step === 'email';
  const invited = invitation !== null;
  const invalidInvite = invited && !/^[a-f0-9]{64}$/.test(invitation);

  useEffect(() => {
    setInvitation(new URLSearchParams(window.location.hash.slice(1)).get('member'));
  }, []);

  function resetChallenge() {
    setChallenge('');
    setChallengeVersion((version) => version + 1);
  }

  async function post(path: string, payload: FormData | Record<string, string>) {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL;
    if (!apiUrl) throw new Error('API unavailable');
    const multipart = payload instanceof FormData;
    const response = await fetch(`${apiUrl}/auth/${path}`, {
      method: 'POST',
      headers: multipart ? undefined : { 'Content-Type': 'application/json' },
      body: multipart ? payload : JSON.stringify(payload),
    });
    if (!response.ok) throw new Error('Registration request failed');
    return response.json();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const code = String(form.get('code') ?? '');
    setPending(true);
    setError(false);
    try {
      if (step === 'mobile') {
        await post('otp/send', { phone, turnstileToken: challenge, language });
        setStep('mobileCode');
      } else if (step === 'mobileCode') {
        const proof = await post('institution/verify-mobile', invited ? { phone, code, inviteToken: invitation } : { phone, code, institutionName });
        if (typeof proof.token !== 'string') throw new Error('Missing registration proof');
        if (typeof proof.institutionName === 'string') setInstitutionName(proof.institutionName);
        setToken(proof.token);
        setStep('email');
      } else if (step === 'email') {
        await post('institution/send-email', { token, email, turnstileToken: challenge, language });
        setStep('emailCode');
      } else if (step === 'emailCode') {
        await post('institution/verify-email', { token, email, code });
        setStep('evidence');
      } else {
        form.set('token', token);
        const result = await post('institution/complete', form);
        const session = await fetch('/api/auth/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: result.accessToken }),
        });
        if (!session.ok) throw new Error('Session unavailable');
        await refreshSession();
        setKind(result.kind === 'member' ? 'member' : 'admin');
        setToken('');
        setStep('complete');
      }
    } catch {
      setError(true);
    } finally {
      if (needsChallenge) resetChallenge();
      setPending(false);
    }
  }

  const input = 'block w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-charcoal-dark';

  return (
    <main className="mx-auto my-12 max-w-lg px-5">
      <h1 className="text-2xl font-bold text-charcoal-dark">{t(invited ? 'memberTitle' : 'title')}</h1>
      {step === 'complete' ? (
        <section className="mt-6 space-y-4 rounded-xl border bg-white p-5">
          <p role="status">{t(kind === 'member' ? 'memberSuccess' : 'success')}</p>
          <button type="button" className="min-h-11 rounded-lg bg-brand-orange px-4 font-semibold text-white" onClick={() => router.replace(localePrefix + (kind === 'member' ? '/institutions/memberships' : '/workspace'))}>{t('openWorkspace')}</button>
        </section>
      ) : (
      <form key={step} onSubmit={submit} className="mt-6 grid gap-4 rounded-xl border bg-white p-5">
        {step === 'mobile' && (
          <>
            {!invited && <label>{t('institutionName')}<input className={input} value={institutionName} onChange={(e) => setInstitutionName(e.target.value)} minLength={2} maxLength={255} required /></label>}
            <label>{t('mobile')}<input className={input} type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required /></label>
          </>
        )}
        {step === 'email' && <label>{t('email')}<input className={input} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>}
        {(step === 'mobileCode' || step === 'emailCode') && (
          <label>{t(step)}<input className={input} name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required /></label>
        )}
        {step === 'evidence' && (
          <>
            <p>{institutionName}</p>
            <label>{t('institutionCode')}<input className={input} name="institutionCode" maxLength={100} required /></label>
            <label>{t('photo')}<input className={input} name="photo" type="file" accept="image/jpeg,image/png" required /></label>
            <p className="text-sm text-gray-muted">{t('evidenceNotice')}</p>
          </>
        )}
        {needsChallenge && siteKey && (
          <Turnstile key={challengeVersion} siteKey={siteKey} onSuccess={setChallenge} onExpire={resetChallenge} onError={resetChallenge}
            options={{ action: step === 'email' ? OTP_TURNSTILE_ACTIONS.emailOtp : undefined }} />
        )}
        {(error || invalidInvite) && <p role="alert" className="text-sm text-red-700">{t(invalidInvite ? 'invalidInvite' : 'error')}</p>}
        {needsChallenge && !siteKey && <p role="alert" className="text-sm text-red-700">{t('securityUnavailable')}</p>}
        <button type="submit" className="min-h-11 rounded-lg bg-brand-orange px-4 font-semibold text-white disabled:opacity-50" disabled={pending || invalidInvite || (needsChallenge && !challenge)}>
          {t(step === 'evidence' ? 'complete' : needsChallenge ? 'sendCode' : 'verifyCode')}
        </button>
        {step !== 'mobile' && <button type="button" className="min-h-11 text-sm underline" disabled={pending} onClick={() => { setStep('mobile'); setToken(''); setError(false); resetChallenge(); }}>{t('restart')}</button>}
      </form>
      )}
    </main>
  );
}
