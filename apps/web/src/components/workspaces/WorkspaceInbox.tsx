'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { workspaceReplies, type WorkspaceInbox as Inbox } from '@indian-job-portal/validation';

const base = '/api/bff/workspace/';
const action =
  'min-h-11 rounded-xl border border-surface-border px-3 py-2 text-sm font-semibold text-[#C2410C] hover:bg-orange-50 disabled:opacity-50';
const panel = 'min-w-0 rounded-2xl border border-surface-border bg-white p-4 sm:p-5';

export function useInbox(active: boolean) {
  const [data, setData] = useState<Inbox>();
  const [error, setError] = useState(false);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  const writing = useRef(false);
  const refresh = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      const result = await fetch(base + 'inbox', { cache: 'no-store', signal: controller.signal });
      if (!result.ok) throw Error();
      const next: Inbox = await result.json();
      if (!Array.isArray(next.threads) || !Array.isArray(next.notifications)) throw Error();
      if (!controller.signal.aborted) {
        setData(next);
        setError(false);
      }
    } catch {
      if (!controller.signal.aborted) setError(true);
    }
  }, []);
  useEffect(() => {
    void refresh();
    const onFocus = () => {
      if (!document.hidden) void refresh();
    };
    window.addEventListener('focus', onFocus);
    const timer = active ? window.setInterval(onFocus, 30000) : undefined;
    return () => {
      request.current?.abort();
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [refresh, active]);
  const write = async (path: string, payload: Record<string, string>) => {
    if (writing.current) return false;
    writing.current = true;
    setBusy(true);
    setFailed(false);
    try {
      const response = await fetch(base + path, {
        method: path === 'read' ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!response.ok) throw Error();
      await refresh();
      return true;
    } catch {
      setFailed(true);
      return false;
    } finally {
      writing.current = false;
      setBusy(false);
    }
  };
  const unread = data?.notifications.filter((n) => !n.read).length ?? 0;
  return { data, error, failed, busy, refresh, write, unread };
}

interface Props {
  state: ReturnType<typeof useInbox>;
  notifications: boolean;
  selected: string | null;
  select: (id: string) => void;
  seeker?: boolean;
  inquiries?: () => void;
}

export function WorkspaceInbox({
  state,
  notifications,
  selected,
  select,
  seeker,
  inquiries,
}: Props) {
  const t = useTranslations('workspaceInbox');
  const locale = useLocale();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const { data, error, failed, busy, refresh, write, unread } = state;
  const [initial, setInitial] = useState<string>();
  useEffect(() => {
    if (!initial && data?.threads.length) setInitial(data.threads[0]?.id);
  }, [data, initial]);
  const current = data?.threads.find((item) => item.id === (selected ?? initial));
  const draft = current ? (drafts[current.id] ?? '') : '';
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [current?.id, current?.messages.length, notifications]);
  const time = (value: string) =>
    new Date(value).toLocaleString(locale === 'hi' ? 'hi-IN' : 'en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  const mark = (key: string) => write('read', { key });
  const status = (key: string) => t(t.has(key) ? key : 'updated');
  return (
    <section className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-xl font-bold">
          {t(notifications ? 'notifications' : 'messages')}
        </h2>
        {notifications && unread > 0 && (
          <button type="button" className={action} disabled={busy} onClick={() => void mark('all')}>
            {t('all')}
          </button>
        )}
        <button type="button" className={action} disabled={busy} onClick={() => void refresh()}>
          {t('refresh')}
        </button>
      </div>
      {(failed || error) && (
        <p role="alert" className="text-red-800">
          {t(failed ? 'writeError' : 'error')}
        </p>
      )}
      {!data && !error && <p role="status">{t('load')}</p>}
      {data &&
        (notifications ? (
          <div className={panel + ' divide-y divide-gray-100'}>
            {!data.notifications.length && <p>{t('empty')}</p>}
            {data.notifications.map((n) => (
              <article key={n.key} className="flex flex-wrap items-center gap-3 py-3">
                <div className="mr-auto min-w-0 break-words">
                  <p className="text-xs text-gray-600">
                    {!n.read && <strong className="mr-2 text-[#C2410C]">{t('unread')}</strong>}
                    {t(n.kind)} · {time(n.time)}
                  </p>
                  <h3 className="mt-1 font-semibold">{n.title}</h3>
                  {n.status && <p className="text-sm">{status(n.status)}</p>}
                </div>
                {!n.read && (
                  <button
                    type="button"
                    disabled={busy}
                    className={action}
                    onClick={() => void mark(n.key)}
                  >
                    {t('read')}
                  </button>
                )}
                {(n.thread || inquiries) && (
                  <button
                    type="button"
                    disabled={busy}
                    className={action}
                    onClick={() => {
                      if (!n.read) void mark(n.key);
                      if (n.thread) select(n.thread);
                      else inquiries?.();
                    }}
                  >
                    {t(n.thread ? 'open' : 'inquiries')}
                  </button>
                )}
              </article>
            ))}
          </div>
        ) : !current ? (
          <div className={panel}>
            <p>{t('noThread')}</p>
            {data.threads.length > 0 && (
              <button type="button" className={action} onClick={() => select(data.threads[0]!.id)}>
                {t('messages')}
              </button>
            )}
          </div>
        ) : (
          <div className="grid min-w-0 gap-4 md:grid-cols-[minmax(210px,30%)_minmax(0,1fr)]">
            <div className="max-h-52 space-y-1 overflow-auto md:max-h-[560px]">
              {data.threads.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  aria-pressed={current.id === item.id}
                  onClick={() => select(item.id)}
                  className={
                    'block w-full rounded-xl border p-3 text-left ' +
                    (current.id === item.id
                      ? 'border-orange-300 bg-orange-50'
                      : 'border-surface-border bg-white')
                  }
                >
                  <span className="block text-xs text-gray-600">
                    {t(item.kind)} · #{item.id.slice(0, 8)}
                  </span>
                  <strong className="block break-words">{item.title}</strong>
                  <span className="text-sm">{item.status ? status(item.status) : t('campus')}</span>
                </button>
              ))}
            </div>
            <div className={panel}>
              <h3 className="break-words font-bold">
                {current.title} · #{current.id.slice(0, 8)}
              </h3>
              <div
                ref={log}
                role="log"
                className="my-4 max-h-80 min-h-24 space-y-3 overflow-y-auto py-2"
              >
                {!current.messages.length && <p className="text-sm text-gray-600">{t('start')}</p>}
                {current.messages.map((m) => (
                  <div
                    key={m.id}
                    className={
                      'w-fit max-w-[90%] rounded-2xl p-3 ' +
                      (m.mine ? 'ml-auto bg-orange-50' : 'bg-gray-100')
                    }
                  >
                    <p className="whitespace-pre-wrap break-words text-sm">
                      {m.reply ? t(m.reply) : m.text}
                    </p>
                    <p className="mt-1 text-xs text-gray-600">
                      {t(m.mine ? 'you' : 'other')} · {time(m.sentAt)}
                    </p>
                  </div>
                ))}
              </div>
              <form
                className="space-y-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!draft.trim() || busy) return;
                  const ok = await write(
                    'messages/' + current.id,
                    seeker ? { reply: draft } : { text: draft.trim() },
                  );
                  if (ok) setDrafts((prev) => ({ ...prev, [current.id]: '' }));
                }}
              >
                {seeker ? (
                  <>
                    <p className="text-sm text-gray-600">{t('privacy')}</p>
                    <select
                      aria-label={t('choose')}
                      required
                      disabled={busy}
                      value={draft}
                      onChange={(e) => setDrafts({ ...drafts, [current.id]: e.target.value })}
                      className="min-h-12 w-full rounded-xl border border-gray-300 px-2"
                    >
                      <option value="">{t('choose')}</option>
                      {workspaceReplies.map((reply) => (
                        <option key={reply} value={reply}>
                          {t(reply)}
                        </option>
                      ))}
                    </select>
                  </>
                ) : (
                  <textarea
                    aria-label={t('compose')}
                    placeholder={t('compose')}
                    className="w-full rounded-xl border border-gray-300 p-3"
                    maxLength={1000}
                    required
                    disabled={busy}
                    value={draft}
                    onChange={(e) => setDrafts({ ...drafts, [current.id]: e.target.value })}
                  />
                )}
                <button
                  className="min-h-11 rounded-xl bg-[#C2410C] px-6 font-semibold text-white disabled:opacity-50"
                  type="submit"
                  disabled={busy || !draft.trim()}
                >
                  {t(busy ? 'sending' : 'send')}
                </button>
              </form>
            </div>
          </div>
        ))}
    </section>
  );
}
