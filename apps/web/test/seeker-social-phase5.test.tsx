import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { MAX_SOCIAL_POSTS, parseSocialPostUrl } from '@indian-job-portal/validation';
import enMessages from '../messages/en.json';
import hiMessages from '../messages/hi.json';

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
  useTranslations: (ns: string) => (key: string) => `${ns}.${key}`,
}));

import { SocialPostCard, SocialPostsSection } from '../src/components/workspaces/seeker/SocialPostsSection';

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

describe('Phase 5 Social Posts', () => {
  it('allows YouTube watch, youtu.be, and shorts URLs and builds nocookie embed URLs', () => {
    expect(parseSocialPostUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ')?.embedUrl).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
    );
    expect(parseSocialPostUrl('https://youtu.be/dQw4w9WgXcQ')?.embedUrl).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
    );
    expect(parseSocialPostUrl('https://youtube.com/shorts/dQw4w9WgXcQ')?.embedUrl).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
    );
  });

  it('allows Instagram, LinkedIn, X, Facebook, Behance, and GitHub as link-only cards', () => {
    for (const [url, platform] of [
      ['https://www.instagram.com/p/abc/', 'instagram'],
      ['https://www.linkedin.com/posts/user_123', 'linkedin'],
      ['https://x.com/user/status/123', 'x'],
      ['https://www.facebook.com/user/posts/123', 'facebook'],
      ['https://www.behance.net/gallery/123/work', 'behance'],
      ['https://github.com/user/repo', 'github'],
    ] as const) {
      const parsed = parseSocialPostUrl(url);
      expect(parsed?.platform).toBe(platform);
      expect(parsed?.embedUrl).toBeUndefined();
    }
  });

  it('rejects raw iframe HTML, http, javascript, wa.me, and unknown domains', () => {
    expect(parseSocialPostUrl('<iframe src="https://youtube.com/embed/dQw4w9WgXcQ"></iframe>')).toBeNull();
    expect(parseSocialPostUrl('http://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(parseSocialPostUrl('javascript:alert(1)')).toBeNull();
    expect(parseSocialPostUrl('https://wa.me/919876543210')).toBeNull();
    expect(parseSocialPostUrl('https://evil.example.com/post')).toBeNull();
  });

  it('renders click-to-load placeholder with ZERO iframes before user tap', () => {
    const tree = SocialPostCard({
      post: {
        id: 'yt-1',
        platform: 'youtube',
        url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        title: 'Electrical Panel Demo',
        sortOrder: 0,
      },
    });
    const iframes = findElements(tree, (el) => el.type === 'iframe');
    expect(iframes.length).toBe(0);
  });

  it('caps rendered posts at MAX_SOCIAL_POSTS (6)', () => {
    const posts = Array.from({ length: 9 }, (_, i) => ({
      id: `p-${i}`,
      platform: 'github' as const,
      url: `https://github.com/user/repo-${i}`,
      sortOrder: i,
    }));
    const tree = SocialPostsSection({ posts });
    const cards = findElements(tree, (el) => el.type === SocialPostCard);
    expect(cards.length).toBe(MAX_SOCIAL_POSTS);
  });

  it('maintains EN/HI key parity for all social post keys', () => {
    expect(Object.keys(enMessages.SeekerWorkspace).sort()).toEqual(
      Object.keys(hiMessages.SeekerWorkspace).sort(),
    );
  });
});
