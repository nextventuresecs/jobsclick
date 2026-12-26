import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

interface CapturedTurnstileProps {
  onWidgetLoad?: () => void;
  onSuccess?: (token: string) => void;
  onError?: () => void;
  onExpire?: () => void;
  onTimeout?: () => void;
}

const captured = vi.hoisted(() => ({ props: null as CapturedTurnstileProps | null }));

vi.mock('@marsidev/react-turnstile', () => ({
  Turnstile: (props: CapturedTurnstileProps) => {
    captured.props = props;
    return React.createElement('div', { 'data-testid': 'mock-turnstile' });
  },
}));

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) => key,
}));

function flattenKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) => {
    const full = prefix ? `${prefix}.${k}` : k;
    return v && typeof v === 'object' && !Array.isArray(v)
      ? flattenKeys(v as Record<string, unknown>, full)
      : [full];
  });
}

function findElement(
  node: React.ReactNode,
  predicate: (el: React.ReactElement<Record<string, unknown>>) => boolean,
): React.ReactElement<Record<string, unknown>> | null {
  if (!React.isValidElement(node)) return null;
  const el = node as React.ReactElement<Record<string, unknown>>;
  if (predicate(el)) return el;
  const children = el.props['children'];
  const list = Array.isArray(children) ? children : [children];
  for (const child of list) {
    const found = findElement(child as React.ReactNode, predicate);
    if (found) return found;
  }
  return null;
}

describe('TurnstileSlot fallback UI & EN/HI parity (P3)', () => {
  beforeEach(() => {
    captured.props = null;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.resetModules();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it('shows unavailable alert when siteKey is missing and placeholder disallowed', async () => {
    const { TurnstileSlot } = await import('../src/components/auth/TurnstileSlot.js');
    const html = renderToStaticMarkup(
      React.createElement(TurnstileSlot, {
        siteKey: undefined,
        action: 'login',
        generation: 0,
        allowTestPlaceholder: false,
        onToken: () => {},
        onRetry: () => {},
      }),
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain('securityVerificationUnavailable');
    expect(html).not.toContain('turnstile-test-placeholder');
  });

  it('shows test placeholder when siteKey is missing and allowTestPlaceholder is true', async () => {
    const { TurnstileSlot } = await import('../src/components/auth/TurnstileSlot.js');
    const html = renderToStaticMarkup(
      React.createElement(TurnstileSlot, {
        siteKey: '',
        action: 'login',
        generation: 0,
        allowTestPlaceholder: true,
        onToken: () => {},
        onRetry: () => {},
      }),
    );
    expect(html).toContain('turnstile-test-placeholder');
  });

  it('renders loading indicator alongside widget while Turnstile loads', async () => {
    const { TurnstileSlot } = await import('../src/components/auth/TurnstileSlot.js');
    const html = renderToStaticMarkup(
      React.createElement(TurnstileSlot, {
        siteKey: '0x4AAAAAA_test_site_key',
        action: 'login',
        generation: 0,
        onToken: () => {},
        onRetry: () => {},
      }),
    );
    expect(html).toContain('mock-turnstile');
    expect(html).toContain('securityCheckLoading');
    expect(html).toContain('role="status"');
  });

  it('handles timeout via latest onTokenRef outside setState updater, plus error/expire/retry/success', async () => {
    vi.useFakeTimers();
    const fakeWindow = {
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
    };
    vi.stubGlobal('window', fakeWindow);

    let state: unknown = 'loading';
    const refs: Array<{ current: unknown }> = [];
    let refIdx = 0;
    let effectCleanup: (() => void) | undefined;
    let runEffect: (() => void | (() => void)) | null = null;
    const captureEffect = (fn: () => void | (() => void)) => {
      runEffect = fn;
    };
    const invokeEffect = (): void | (() => void) => (runEffect ? runEffect() : undefined);
    let inStateUpdater = false;
    const tokenCalls: string[] = [];

    const mockSetState = (next: unknown) => {
      if (typeof next === 'function') {
        inStateUpdater = true;
        try {
          state = (next as (prev: unknown) => unknown)(state);
        } finally {
          inStateUpdater = false;
        }
      } else {
        state = next;
      }
    };

    vi.resetModules();
    vi.doMock('react', async () => {
      const actual = await vi.importActual<typeof import('react')>('react');
      return {
        ...actual,
        useState: (init: unknown) => [state ?? init, mockSetState],
        useRef: (init: unknown) => {
          const idx = refIdx++;
          if (!refs[idx]) refs[idx] = { current: init };
          return refs[idx];
        },
        useEffect: captureEffect,
      };
    });

    const { TurnstileSlot } = await import('../src/components/auth/TurnstileSlot.js');
    const onRetry = vi.fn();
    const firstOnToken = vi.fn((tok: string) => {
      expect(inStateUpdater).toBe(false);
      tokenCalls.push(`first:${tok}`);
    });
    const secondOnToken = vi.fn((tok: string) => {
      expect(inStateUpdater).toBe(false);
      tokenCalls.push(`second:${tok}`);
    });

    const renderSlot = (onToken: (t: string) => void) => {
      refIdx = 0;
      return TurnstileSlot({
        siteKey: '0x4AAAAAA_test_site_key',
        action: 'login',
        generation: 0,
        onToken,
        onRetry,
      });
    };

    // 1. Mount & start 10s timer; update onToken before timeout fires
    renderSlot(firstOnToken);
    const cleanup = invokeEffect();
    effectCleanup = typeof cleanup === 'function' ? cleanup : undefined;
    renderSlot(secondOnToken);

    vi.advanceTimersByTime(10_000);
    expect(state).toBe('timeout');
    expect(firstOnToken).not.toHaveBeenCalled();
    expect(secondOnToken).toHaveBeenCalledWith('');

    // Render timeout state and click retry
    const timeoutTree = renderSlot(secondOnToken);
    const retryBtn = findElement(timeoutTree, (el) => el.type === 'button');
    expect(retryBtn).not.toBeNull();
    (retryBtn!.props['onClick'] as () => void)();
    expect(onRetry).toHaveBeenCalledTimes(1);

    // 2. Error clears token and transitions to error
    state = 'loading';
    const loadedTree = renderSlot(secondOnToken);
    const turnstileEl = findElement(loadedTree, (el) => typeof el.props['onError'] === 'function');
    expect(turnstileEl).not.toBeNull();
    (turnstileEl!.props['onError'] as () => void)();
    expect(state).toBe('error');
    const errorTree = renderSlot(secondOnToken);
    expect(renderToStaticMarkup(errorTree)).toContain('securityCheckFailed');

    // 3. Expire transitions to expired (distinct from slow-connection timeout)
    state = 'loading';
    const treeForExpire = renderSlot(secondOnToken);
    const turnstileExpire = findElement(treeForExpire, (el) => typeof el.props['onExpire'] === 'function');
    (turnstileExpire!.props['onExpire'] as () => void)();
    expect(state).toBe('expired');
    const expiredTree = renderSlot(secondOnToken);
    expect(renderToStaticMarkup(expiredTree)).toContain('securityCheckExpired');

    // 4. Success clears timer and forwards real token
    state = 'loading';
    const treeForSuccess = renderSlot(secondOnToken);
    const turnstileSuccess = findElement(treeForSuccess, (el) => typeof el.props['onSuccess'] === 'function');
    (turnstileSuccess!.props['onSuccess'] as (t: string) => void)('tok_real_123');
    expect(state).toBe('ready');
    expect(secondOnToken).toHaveBeenLastCalledWith('tok_real_123');

    effectCleanup?.();
    vi.doUnmock('react');
  });

  it('AuthModal and LinkPhoneModal reuse TurnstileSlot and remain fail-closed', () => {
    const authModal = readFileSync(
      resolve(__dirname, '../src/components/auth/AuthModal.tsx'),
      'utf8',
    );
    const linkPhoneModal = readFileSync(
      resolve(__dirname, '../src/components/auth/LinkPhoneModal.tsx'),
      'utf8',
    );
    expect(authModal).toContain('TurnstileSlot');
    expect(authModal).toContain('const canSend = consentAccepted && Boolean(turnstileToken || isTestEnv());');
    expect(linkPhoneModal).toContain('TurnstileSlot');
    expect(linkPhoneModal).toContain('!turnstileToken');
  });

  it('keeps Auth translation keys identical between en.json and hi.json', () => {
    const en = JSON.parse(readFileSync(resolve(__dirname, '../messages/en.json'), 'utf8'));
    const hi = JSON.parse(readFileSync(resolve(__dirname, '../messages/hi.json'), 'utf8'));
    expect(en.Auth.securityCheckLoading).toBeTruthy();
    expect(en.Auth.securityCheckFailed).toBeTruthy();
    expect(en.Auth.securityCheckTimeout).toBeTruthy();
    expect(en.Auth.securityCheckExpired).toBeTruthy();
    expect(en.Auth.securityCheckRetry).toBeTruthy();
    expect(en.Auth.modalLoading).toBeTruthy();
    expect(flattenKeys(en.Auth).sort()).toEqual(flattenKeys(hi.Auth).sort());
  });
});
