import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  FREE_SOCIAL_POST_LIMIT,
  MAX_SOCIAL_POSTS,
  type SocialPostItem,
} from '@indian-job-portal/validation';

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  return {
    ...actual,
    useState: (initial: unknown) => [
      typeof initial === 'function' ? (initial as () => unknown)() : initial,
      vi.fn(),
    ],
  };
});

vi.mock('next-intl', () => ({
  useTranslations: (ns: string) => (key: string, values?: Record<string, unknown>) => {
    if (!values) return `${ns}.${key}`;
    const suffix = Object.entries(values)
      .map(([k, v]) => `${k}=${String(v)}`)
      .join(',');
    return `${ns}.${key}(${suffix})`;
  },
}));

import {
  SocialPostCard,
  SocialPostsSection,
} from '../src/components/workspaces/seeker/SocialPostsSection';

function findElements(
  node: React.ReactNode,
  predicate: (el: React.ReactElement<Record<string, unknown>>) => boolean,
  found: Array<React.ReactElement<Record<string, unknown>>> = [],
): Array<React.ReactElement<Record<string, unknown>>> {
  if (!node || typeof node !== 'object') return found;
  if (Array.isArray(node)) {
    for (const child of node) findElements(child, predicate, found);
    return found;
  }
  if (React.isValidElement(node)) {
    const el = node as React.ReactElement<Record<string, unknown>>;
    if (predicate(el)) found.push(el);
    findElements(el.props['children'] as React.ReactNode, predicate, found);
  }
  return found;
}

function collectText(node: React.ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(collectText).join('');
  if (React.isValidElement(node)) {
    const el = node as React.ReactElement<Record<string, unknown>>;
    return collectText(el.props['children'] as React.ReactNode);
  }
  return '';
}

function makePosts(count: number): SocialPostItem[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p-${i + 1}`,
    platform: 'github' as const,
    url: `https://github.com/user/project-${i + 1}`,
    title: `Project ${i + 1}`,
    sortOrder: i,
  }));
}

describe('SocialPostsSection Freemium Paywall', () => {
  it('shows 2 / 2 free slot meter, hides add form, and displays Paywall Card at default free limit', () => {
    const tree = SocialPostsSection({
      posts: makePosts(FREE_SOCIAL_POST_LIMIT),
      editable: true,
      onAdd: vi.fn(),
      onRemove: vi.fn(),
    });

    const meter = findElements(tree, (el) => el.props['data-testid'] === 'social-slot-meter');
    expect(meter).toHaveLength(1);
    expect(collectText(meter[0])).toContain(
      `SeekerWorkspace.socialSlotFreeLabel(used=${FREE_SOCIAL_POST_LIMIT},limit=${FREE_SOCIAL_POST_LIMIT})`,
    );

    const forms = findElements(tree, (el) => el.type === 'form');
    expect(forms).toHaveLength(0);

    const paywall = findElements(tree, (el) => el.props['data-testid'] === 'social-paywall-card');
    expect(paywall).toHaveLength(1);
    const paywallText = collectText(paywall[0]);
    expect(paywallText).toContain('SeekerWorkspace.socialPaywallBadge');
    expect(paywallText).toContain('SeekerWorkspace.socialPaywallTitle');
    expect(paywallText).toContain('SeekerWorkspace.socialPaywallDesc');
  });

  it('allows adding post #3 when allowedLimit={3} (unlocked slot via ledger entitlement)', () => {
    const tree = SocialPostsSection({
      posts: makePosts(2),
      editable: true,
      allowedLimit: 3,
      onAdd: vi.fn(),
      onRemove: vi.fn(),
    });

    const meter = findElements(tree, (el) => el.props['data-testid'] === 'social-slot-meter');
    expect(meter).toHaveLength(1);
    expect(collectText(meter[0])).toContain(
      'SeekerWorkspace.socialSlotUnlockedLabel(used=2,limit=3)',
    );

    const forms = findElements(tree, (el) => el.type === 'form');
    expect(forms).toHaveLength(1);

    const paywall = findElements(tree, (el) => el.props['data-testid'] === 'social-paywall-card');
    expect(paywall).toHaveLength(0);
  });

  it('never renders add form or paywall upgrade when posts.length === MAX_SOCIAL_POSTS (6)', () => {
    const tree = SocialPostsSection({
      posts: makePosts(MAX_SOCIAL_POSTS),
      editable: true,
      allowedLimit: MAX_SOCIAL_POSTS,
      onAdd: vi.fn(),
      onRequestUpgrade: vi.fn(),
    });

    expect(findElements(tree, (el) => el.type === 'form')).toHaveLength(0);
    expect(
      findElements(tree, (el) => el.props['data-testid'] === 'social-paywall-card'),
    ).toHaveLength(0);
  });

  it('does not render unsafe URLs (javascript:, tel:, raw <iframe>)', () => {
    const unsafePosts: SocialPostItem[] = [
      {
        id: 'u-1',
        platform: 'youtube',
        url: 'javascript:alert(1)',
        title: 'XSS',
        sortOrder: 0,
      },
      {
        id: 'u-2',
        platform: 'instagram',
        url: 'tel:+919876543210',
        title: 'Phone leak',
        sortOrder: 1,
      },
      {
        id: 'u-3',
        platform: 'youtube',
        url: '<iframe src="https://evil.example/embed"></iframe>',
        title: 'Raw iframe',
        sortOrder: 2,
      },
    ];

    const sectionTree = SocialPostsSection({ posts: unsafePosts, editable: true });
    expect(findElements(sectionTree, (el) => el.type === SocialPostCard)).toHaveLength(0);
    expect(findElements(sectionTree, (el) => el.type === 'iframe')).toHaveLength(0);

    for (const bad of unsafePosts) {
      expect(SocialPostCard({ post: bad })).toBeNull();
    }
  });

  it('calls onRequestUpgrade when CTA is provided and renders pending notice when omitted', () => {
    const onRequestUpgrade = vi.fn();
    const withCta = SocialPostsSection({
      posts: makePosts(FREE_SOCIAL_POST_LIMIT),
      editable: true,
      onRequestUpgrade,
    });

    const buttons = findElements(withCta, (el) => el.type === 'button');
    const upgradeButton = buttons.find((btn) =>
      collectText(btn).includes('SeekerWorkspace.socialPaywallCta'),
    );
    expect(upgradeButton).toBeDefined();
    expect(String(upgradeButton?.props['className'])).toContain('min-h-11');
    const onClick = upgradeButton?.props['onClick'] as (() => void) | undefined;
    onClick?.();
    expect(onRequestUpgrade).toHaveBeenCalledTimes(1);
    expect(collectText(withCta)).not.toContain('SeekerWorkspace.socialPaywallPendingNotice');

    const withoutCta = SocialPostsSection({
      posts: makePosts(FREE_SOCIAL_POST_LIMIT),
      editable: true,
    });
    const paywallWithoutCta = findElements(
      withoutCta,
      (el) => el.props['data-testid'] === 'social-paywall-card',
    );
    expect(paywallWithoutCta).toHaveLength(1);
    expect(collectText(paywallWithoutCta[0])).toContain(
      'SeekerWorkspace.socialPaywallPendingNotice',
    );
    expect(
      findElements(paywallWithoutCta[0], (el) => el.type === 'button'),
    ).toHaveLength(0);
  });
});
