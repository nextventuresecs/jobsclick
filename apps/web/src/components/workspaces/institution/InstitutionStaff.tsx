'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useLocale, useTranslations } from 'next-intl';

interface Invitation {
  id: string;
  email: string;
  status: string;
}

const endpoint = '/api/bff/auth/institution/staff-invites';

export function InstitutionStaff() {
  const t = useTranslations('InstitutionStaff');
  const localePrefix = useLocale() === 'hi' ? '/hi' : '';
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [link, setLink] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch(endpoint, { cache: 'no-store', signal });
      if (!response.ok) throw new Error('Staff list unavailable');
      const rows: Invitation[] = await response.json();
      if (!signal?.aborted) setInvitations(rows);
    } catch {
      if (!signal?.aborted) setError(true);
    }
  }, []);

  useEffect(() => {
    const request = new AbortController();
    void refresh(request.signal);
    return () => request.abort();
  }, [refresh]);

  async function issue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setError(false);
    setLink('');
    try {
      const res = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: new FormData(form).get('email') }),
      });
      if (!res.ok) throw new Error('Staff invite unavailable');
      const data: { token: string } = await res.json();
      if (!/^[a-f0-9]{64}$/.test(data.token)) throw new Error('Staff token unavailable');
      const invitation = new URL(`${localePrefix}/institutions/register`, window.location.origin);
      invitation.hash = new URLSearchParams({ member: data.token }).toString();
      setLink(invitation.href);
      form.reset();
      await refresh();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  async function revoke(id: string) {
    setBusy(true);
    setError(false);
    try {
      const response = await fetch(`${endpoint}/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!response.ok) throw new Error('Staff revocation unavailable');
      setLink('');
      await refresh();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-5 rounded-xl border bg-white p-5">
      <h2 className="text-lg font-semibold">{t('title')}</h2>
      <form onSubmit={issue} className="space-y-3">
        <label className="block">{t('email')}<input type="email" name="email" autoComplete="email" required className="block w-full max-w-md rounded-lg border px-3 py-2" /></label>
        <button type="submit" disabled={busy} className="min-h-11 rounded-lg bg-brand-orange px-4 text-white disabled:opacity-50">{t('issue')}</button>
      </form>
      {link && <label className="block">{t('shareLink')}<input className="block w-full rounded-lg border px-3 py-2" value={link} readOnly onFocus={(event) => event.target.select()} /></label>}
      {error && <p role="alert" className="text-red-700">{t('error')}</p>}
      <ul className="divide-y">
        {invitations.map((invite) => (
          <li key={invite.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
            <span>{invite.email} · {t('status', { status: invite.status })}</span>
            {(invite.status === 'active' || invite.status === 'invited') && <button type="button" disabled={busy} className="min-h-11 text-sm underline" onClick={() => void revoke(invite.id)}>{t('revoke')}</button>}
          </li>
        ))}
      </ul>
    </section>
  );
}
