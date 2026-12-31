'use client';

import React, { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  Bold,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
} from 'lucide-react';
import { SafeMarkdownText } from './SafeMarkdownText';
import { InlineFieldError } from './InlineFieldError';

export type MarkdownAction =
  | 'bold'
  | 'italic'
  | 'heading'
  | 'bullet'
  | 'numbered'
  | 'link';

export function applyMarkdownFormat(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  action: MarkdownAction,
): { nextValue: string; nextStart: number; nextEnd: number } {
  const selected = value.slice(selectionStart, selectionEnd);
  const before = value.slice(0, selectionStart);
  const after = value.slice(selectionEnd);

  if (action === 'bold') {
    const inner = selected || 'bold text';
    const nextValue = `${before}**${inner}**${after}`;
    return { nextValue, nextStart: selectionStart + 2, nextEnd: selectionStart + 2 + inner.length };
  }

  if (action === 'italic') {
    const inner = selected || 'italic text';
    const nextValue = `${before}*${inner}*${after}`;
    return { nextValue, nextStart: selectionStart + 1, nextEnd: selectionStart + 1 + inner.length };
  }

  if (action === 'link') {
    const label = selected || 'link text';
    const suffix = '](https://)';
    const nextValue = `${before}[${label}${suffix}${after}`;
    const cursor = selectionStart + 1 + label.length + 2;
    return { nextValue, nextStart: cursor, nextEnd: cursor + 8 };
  }

  // Line-prefix formats (heading, bullet, numbered)
  const lineStart = before.lastIndexOf('\n') + 1;
  const linePrefix = value.slice(lineStart, selectionStart);
  const target = selected || 'Item';

  if (action === 'heading') {
    const nextValue = `${value.slice(0, lineStart)}### ${linePrefix}${target}${after}`;
    const start = lineStart + 4 + linePrefix.length;
    return { nextValue, nextStart: start, nextEnd: start + target.length };
  }

  const lines = target.split('\n');
  const formatted = lines
    .map((line, idx) => (action === 'numbered' ? `${idx + 1}. ${line}` : `- ${line}`))
    .join('\n');
  const nextValue = `${before}${formatted}${after}`;
  return {
    nextValue,
    nextStart: selectionStart,
    nextEnd: selectionStart + formatted.length,
  };
}

interface MarkdownEditorFieldProps {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly onChange: (nextValue: string) => void;
  readonly maxLength: number;
  readonly rows?: number;
  readonly placeholder?: string;
  readonly error?: string;
  readonly errorId?: string;
}

export function MarkdownEditorField({
  id,
  label,
  value,
  onChange,
  maxLength,
  rows = 5,
  placeholder,
  error,
  errorId,
}: MarkdownEditorFieldProps) {
  const t = useTranslations('SeekerWorkspace');
  const [mode, setMode] = useState<'write' | 'preview'>('write');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const safeValue = value ?? '';

  const runAction = (action: MarkdownAction) => {
    const el = textareaRef.current;
    const start = el ? el.selectionStart : safeValue.length;
    const end = el ? el.selectionEnd : safeValue.length;
    const { nextValue, nextStart, nextEnd } = applyMarkdownFormat(
      safeValue,
      start,
      end,
      action,
    );
    const clamped = nextValue.slice(0, maxLength);
    onChange(clamped);
    setMode('write');
    requestAnimationFrame(() => {
      const target = textareaRef.current;
      if (!target) return;
      target.focus();
      target.setSelectionRange(
        Math.min(nextStart, clamped.length),
        Math.min(nextEnd, clamped.length),
      );
    });
  };

  const tools: ReadonlyArray<{
    action: MarkdownAction;
    label: string;
    Icon: typeof Bold;
  }> = [
    { action: 'bold', label: t('mdBold'), Icon: Bold },
    { action: 'italic', label: t('mdItalic'), Icon: Italic },
    { action: 'heading', label: t('mdHeading'), Icon: Heading3 },
    { action: 'bullet', label: t('mdBulletList'), Icon: List },
    { action: 'numbered', label: t('mdNumberedList'), Icon: ListOrdered },
    { action: 'link', label: t('mdLink'), Icon: Link2 },
  ];

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-semibold text-slate-700">
        {label}
      </label>

      <div
        className={`overflow-hidden rounded-xl border bg-white transition-colors focus-within:ring-2 ${
          error
            ? 'border-red-400 focus-within:border-red-500 focus-within:ring-red-500/20'
            : 'border-slate-200 focus-within:border-[#C2410C] focus-within:ring-[#C2410C]/20'
        }`}
      >
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-2 py-1.5">
          <div className="flex flex-wrap items-center gap-0.5">
            {tools.map(({ action, label: toolLabel, Icon }) => (
              <button
                key={action}
                type="button"
                aria-label={toolLabel}
                title={toolLabel}
                onClick={() => runAction(action)}
                className="inline-flex size-9 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25"
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </button>
            ))}
          </div>

          <div
            role="tablist"
            aria-label={label}
            className="inline-flex items-center rounded-lg bg-slate-200/70 p-0.5"
          >
            {(['write', 'preview'] as const).map((tab) => {
              const active = mode === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setMode(tab)}
                  className={`min-h-7 rounded-md px-2.5 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25 ${
                    active ? 'bg-white text-slate-900' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab === 'write' ? t('mdWrite') : t('mdPreview')}
                </button>
              );
            })}
          </div>
        </div>

        {/* Editor or Preview Surface */}
        {mode === 'write' ? (
          <textarea
            ref={textareaRef}
            id={id}
            rows={rows}
            maxLength={maxLength}
            value={safeValue}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            aria-invalid={Boolean(error)}
            aria-describedby={error && errorId ? errorId : undefined}
            className="block w-full resize-y border-0 bg-white px-3.5 py-3 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-0"
          />
        ) : (
          <div className="min-h-[112px] px-3.5 py-3">
            {safeValue.trim() ? (
              <SafeMarkdownText content={safeValue} />
            ) : (
              <p className="text-sm text-slate-400">{t('mdPreviewEmpty')}</p>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-3.5 py-1.5 text-[11px] text-slate-500">
          <span>{t('mdHint')}</span>
          <span className="font-medium tabular-nums">
            {safeValue.length}/{maxLength}
          </span>
        </div>
      </div>

      <InlineFieldError id={errorId} message={error} />
    </div>
  );
}
