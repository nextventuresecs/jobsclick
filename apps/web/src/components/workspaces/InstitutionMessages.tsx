'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import type { InstitutionStudentMessage } from '@indian-job-portal/validation';

export function InstitutionMessages({ studentId }: { readonly studentId?: string }) {
  const t = useTranslations('InstitutionStudentWorkspace');
  const format = useFormatter();
  const endpoint = studentId
    ? `/api/bff/profiles/institution/students/${encodeURIComponent(studentId)}/messages`
    : '/api/bff/profiles/seeker/me/institution-messages';
  const [messages, setMessages] = useState<InstitutionStudentMessage[] | null>(null);
  const [draft, setDraft] = useState('');
  const [status, setStatus] = useState<
    'loading' | 'ready' | 'sending' | 'unavailable' | 'contact' | 'failed'
  >('loading');

  useEffect(() => {
    const request = new AbortController();
    void fetch(endpoint, { cache: 'no-store', signal: request.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('INSTITUTION_MESSAGES_UNAVAILABLE');
        const data: InstitutionStudentMessage[] = await response.json();
        if (!request.signal.aborted) {
          setMessages(data);
          setStatus('ready');
        }
      })
      .catch(() => {
        if (!request.signal.aborted) setStatus('unavailable');
      });
    return () => request.abort();
  }, [endpoint]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!studentId || !draft.trim() || status === 'sending') return;
    setStatus('sending');
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: draft }),
      });
      if (response.status === 404 || response.status === 403) {
        setMessages(null);
        setStatus('unavailable');
        return;
      }
      if (!response.ok) {
        const problem = await response.json().catch(() => null);
        setStatus(
          problem?.code === 'INSTITUTION_MESSAGE_CONTACT_NOT_ALLOWED' ? 'contact' : 'failed',
        );
        return;
      }
      const message: InstitutionStudentMessage = await response.json();
      setMessages((previous) => [message, ...(previous ?? [])].slice(0, 50));
      setDraft('');
      setStatus('ready');
    } catch {
      setStatus('failed');
    }
  }

  return (
    <section
      className="space-y-3 rounded-xl border border-surface-border bg-white p-4 text-sm"
      aria-label={t('messages')}
    >
      <h3 className="font-semibold text-charcoal-dark">{t('messages')}</h3>
      {status === 'loading' && (
        <p role="status" className="text-xs text-gray-muted">
          {t('loading')}
        </p>
      )}
      {status === 'unavailable' && (
        <p role="alert" className="text-xs text-red-700">
          {t('unavailable')}
        </p>
      )}
      {messages?.length === 0 && <p className="text-xs text-gray-muted">{t('noMessages')}</p>}
      {!!messages?.length && (
        <ul className="max-h-80 space-y-2 overflow-auto">
          {messages.map((message) => (
            <li key={message.id} className="rounded-lg border border-surface-border p-3">
              <p className="whitespace-pre-wrap break-words text-charcoal">{message.body}</p>
              <time className="mt-1 block text-xs text-gray-muted" dateTime={message.createdAt}>
                {format.dateTime(new Date(message.createdAt), {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </time>
            </li>
          ))}
        </ul>
      )}
      {studentId && messages && (
        <form onSubmit={(event) => void send(event)} className="space-y-2">
          <label className="block text-xs font-medium text-charcoal-dark">
            {t('messageBody')}
            <textarea
              className="mt-1 block w-full rounded-lg border border-surface-border p-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              value={draft}
              maxLength={1000}
              onChange={(event) => setDraft(event.target.value)}
              required
              disabled={status === 'sending'}
            />
          </label>
          {(status === 'contact' || status === 'failed') && (
            <p role="alert" className="text-xs text-red-700">
              {t(status === 'contact' ? 'contactError' : 'sendError')}
            </p>
          )}
          <button
            type="submit"
            className="min-h-11 rounded-lg border border-surface-border px-4 text-xs font-semibold text-charcoal-dark hover:bg-gray-soft disabled:opacity-50"
            disabled={!draft.trim() || status === 'sending'}
          >
            {t('send')}
          </button>
        </form>
      )}
    </section>
  );
}
