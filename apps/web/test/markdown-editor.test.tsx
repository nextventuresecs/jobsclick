import React from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next-intl', () => ({
  useTranslations: (ns: string) => (key: string) => `${ns}.${key}`,
}));

import { SafeMarkdownText } from '../src/components/workspaces/seeker/SafeMarkdownText';
import { applyMarkdownFormat } from '../src/components/workspaces/seeker/MarkdownEditorField';

function findElements(
  node: React.ReactNode,
  predicate: (el: React.ReactElement<Record<string, unknown>>) => boolean,
): React.ReactElement<Record<string, unknown>>[] {
  const out: React.ReactElement<Record<string, unknown>>[] = [];
  if (Array.isArray(node)) {
    for (const child of node) out.push(...findElements(child, predicate));
  } else if (React.isValidElement<Record<string, unknown>>(node)) {
    if (predicate(node)) out.push(node);
    out.push(...findElements(node.props['children'] as React.ReactNode, predicate));
  }
  return out;
}

function flattenText(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(flattenText).join('');
  if (React.isValidElement<Record<string, unknown>>(node)) {
    return flattenText(node.props['children'] as React.ReactNode);
  }
  return '';
}

describe('SafeMarkdownText & applyMarkdownFormat', () => {
  it('renders headings, bold, italic, bullet lists, numbered lists, and safe https links', () => {
    const md = [
      '### Summary',
      'Built **scalable** *systems* with [GitHub](https://github.com/test).',
      '- Item one',
      '- Item two',
      '1. First',
      '2. Second',
    ].join('\n');

    const tree = SafeMarkdownText({ content: md });
    expect(findElements(tree, (el) => el.type === 'h4')).toHaveLength(1);
    expect(findElements(tree, (el) => el.type === 'strong')).toHaveLength(1);
    expect(findElements(tree, (el) => el.type === 'em')).toHaveLength(1);
    expect(findElements(tree, (el) => el.type === 'ul')).toHaveLength(1);
    expect(findElements(tree, (el) => el.type === 'ol')).toHaveLength(1);
    const links = findElements(tree, (el) => el.type === 'a');
    expect(links).toHaveLength(1);
    expect(links[0]!.props['href']).toBe('https://github.com/test');
    expect(links[0]!.props['rel']).toBe('noopener noreferrer');
  });

  it('blocks dangerous URL schemes and leaves raw HTML escaped as plain text', () => {
    const md = [
      'Click [bad](javascript:alert(1)) or [data](data:text/html,hi)',
      '<script>alert(1)</script>',
    ].join('\n');

    const tree = SafeMarkdownText({ content: md });
    expect(findElements(tree, (el) => el.type === 'a')).toHaveLength(0);
    expect(flattenText(tree)).toContain('<script>alert(1)</script>');
  });

  it('applies bold, italic, heading, list, and link formatting helpers', () => {
    expect(applyMarkdownFormat('hello world', 6, 11, 'bold').nextValue).toBe('hello **world**');
    expect(applyMarkdownFormat('hello world', 6, 11, 'italic').nextValue).toBe('hello *world*');
    expect(applyMarkdownFormat('Title', 0, 5, 'heading').nextValue).toBe('### Title');
    expect(applyMarkdownFormat('one\ntwo', 0, 7, 'bullet').nextValue).toBe('- one\n- two');
    expect(applyMarkdownFormat('one\ntwo', 0, 7, 'numbered').nextValue).toBe('1. one\n2. two');
    expect(applyMarkdownFormat('Docs', 0, 4, 'link').nextValue).toBe('[Docs](https://)');
  });
});
