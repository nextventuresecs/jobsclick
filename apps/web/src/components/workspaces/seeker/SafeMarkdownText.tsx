'use client';

import React from 'react';
import { safeHttpUrl } from '../../../lib/safe-url';

interface SafeMarkdownTextProps {
  readonly content: string;
  readonly className?: string;
}

const INLINE_TOKEN_RE = /(\*\*[^*]+\*\*|\*[^*\n]+\*|\[[^\]]+\]\([^)\s]+\))/g;

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let tokenIndex = 0;

  INLINE_TOKEN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = INLINE_TOKEN_RE.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const raw = match[0];
    const key = `${keyPrefix}-${tokenIndex++}`;

    if (raw.startsWith('**') && raw.endsWith('**') && raw.length > 4) {
      nodes.push(
        <strong key={key} className="font-semibold text-slate-900">
          {raw.slice(2, -2)}
        </strong>,
      );
    } else if (raw.startsWith('*') && raw.endsWith('*') && raw.length > 2) {
      nodes.push(
        <em key={key} className="italic">
          {raw.slice(1, -1)}
        </em>,
      );
    } else if (raw.startsWith('[')) {
      const splitIdx = raw.indexOf('](');
      const label = raw.slice(1, splitIdx);
      const urlRaw = raw.slice(splitIdx + 2, -1);
      const safeHref = safeHttpUrl(urlRaw);
      if (safeHref) {
        nodes.push(
          <a
            key={key}
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-[#C2410C] underline underline-offset-2 hover:text-[#9A3412]"
          >
            {label}
          </a>,
        );
      } else {
        nodes.push(raw);
      }
    } else {
      nodes.push(raw);
    }
    lastIndex = match.index + raw.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

/**
 * Lightweight, zero-dangerouslySetInnerHTML Markdown renderer for seeker bios
 * and descriptions. Supports headings (#/##/###), bullet lists (-/*), numbered
 * lists (1.), **bold**, *italic*, and safe http/https [links](url).
 */
export function SafeMarkdownText({ content, className = '' }: SafeMarkdownTextProps) {
  const lines = (content ?? '').replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const line = lines[i] ?? '';
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Heading (#, ##, ###)
    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      blocks.push(
        <h4 key={`b-${blockKey++}`} className="text-sm font-semibold text-slate-900">
          {renderInline(headingMatch[2] ?? '', `h-${blockKey}`)}
        </h4>,
      );
      i += 1;
      continue;
    }

    // Bullet list (- or *)
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test((lines[i] ?? '').trim())) {
        items.push((lines[i] ?? '').trim().replace(/^[-*]\s+/, ''));
        i += 1;
      }
      const listKey = blockKey++;
      blocks.push(
        <ul key={`b-${listKey}`} className="list-disc space-y-1 pl-5">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, `ul-${listKey}-${idx}`)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    // Numbered list (1. 2. ...)
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test((lines[i] ?? '').trim())) {
        items.push((lines[i] ?? '').trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      const listKey = blockKey++;
      blocks.push(
        <ol key={`b-${listKey}`} className="list-decimal space-y-1 pl-5">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, `ol-${listKey}-${idx}`)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    // Paragraph (join consecutive non-special lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = (lines[i] ?? '').trim();
      if (!cur || /^(#{1,3})\s+/.test(cur) || /^[-*]\s+/.test(cur) || /^\d+\.\s+/.test(cur)) {
        break;
      }
      paraLines.push(cur);
      i += 1;
    }
    const pKey = blockKey++;
    blocks.push(
      <p key={`b-${pKey}`}>
        {paraLines.map((pLine, idx) => (
          <React.Fragment key={idx}>
            {idx > 0 && <br />}
            {renderInline(pLine, `p-${pKey}-${idx}`)}
          </React.Fragment>
        ))}
      </p>,
    );
  }

  return (
    <div className={`space-y-2 text-sm leading-relaxed text-slate-700 ${className}`}>
      {blocks}
    </div>
  );
}
