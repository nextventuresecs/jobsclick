import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextIntlClientProvider } from 'next-intl';
import { renderToStaticMarkup } from 'react-dom/server';
import { Navbar } from '../src/components/layout/Navbar';
import en from '../messages/en.json';
import hi from '../messages/hi.json';

const app = vi.hoisted(() => ({
  isAuthenticated: true,
  currentUserRole: 'employer',
  logout: vi.fn<(_all?: boolean) => Promise<void>>(),
  addToast: vi.fn(),
}));

vi.mock('../src/context/AppContext', () => ({ useApp: () => app }));
vi.mock('next/navigation', () => ({ usePathname: () => '/' }));

function findAction(node: React.ReactNode, label: string): (() => Promise<void>) | undefined {
  for (const child of React.Children.toArray(node)) {
    if (!React.isValidElement<{ children?: React.ReactNode; onClick?: () => Promise<void> }>(child)) continue;
    if (child.type === 'button' && child.props.children === label) return child.props.onClick;
    const nested = findAction(child.props.children, label);
    if (nested) return nested;
  }
  return undefined;
}

describe('AUTH-06 navigation', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it.each([
    ['en', en, 'Sign out of all devices'],
    ['hi', hi, 'सभी डिवाइस से साइन आउट करें'],
  ] as const)('renders an all-device option alongside current-device sign-out in %s', (locale, messages, label) => {
    const markup = renderToStaticMarkup(
      <NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC">
        <Navbar />
      </NextIntlClientProvider>,
    );
    expect(markup).toContain(label);
    expect(markup).toContain(messages.Navigation.signOut);
  });

  it('requires confirmation for all devices and leaves single-device sign-out available', async () => {
    const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
    vi.stubGlobal('window', { confirm });
    const actions: Record<string, () => Promise<void>> = {};
    function CaptureNavbar() {
      const tree = Navbar({});
      actions.current = findAction(tree, en.Navigation.signOut)!;
      actions.all = findAction(tree, en.Navigation.signOutAll)!;
      return tree;
    }
    renderToStaticMarkup(
      <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
        <CaptureNavbar />
      </NextIntlClientProvider>,
    );

    await actions.all!();
    expect(app.logout).not.toHaveBeenCalled();
    app.logout.mockRejectedValueOnce(new Error('UPSTREAM_ERROR'));
    await actions.all!();
    expect(app.logout).toHaveBeenLastCalledWith(true);
    expect(app.addToast).toHaveBeenCalledWith({
      type: 'error',
      title: en.Navigation.signOutAllFailed,
      description: en.Navigation.signOutAllRetry,
    });
    await actions.current!();
    expect(app.logout).toHaveBeenLastCalledWith();
    expect(confirm).toHaveBeenCalledTimes(2);
  });
});
