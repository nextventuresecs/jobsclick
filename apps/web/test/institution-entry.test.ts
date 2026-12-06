import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { middleware } from '../src/middleware';

describe('institution sign-in entry', () => {
  it.each(['/workspace', '/hi/workspace'])('serves %s as a public login shell only with the institution entry flag', (path) => {
    const link = middleware(new NextRequest(`https://example.test${path}?signIn=institution`));
    expect(link.headers.get('location')).toBeNull();
    const protectedPage = middleware(new NextRequest(`https://example.test${path}`));
    expect(protectedPage.headers.get('location')).toContain('authRequired=1');
  });
});
