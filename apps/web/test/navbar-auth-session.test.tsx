import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextIntlClientProvider } from 'next-intl';
import { renderToStaticMarkup } from 'react-dom/server';
import { Navbar } from '../src/components/layout/Navbar';
import { LanguageSwitcher } from '../src/components/language-switcher';
import { SeekerShell } from '../src/components/workspaces/seeker/SeekerShell';
import WorkspaceLayout from '../src/app/workspace/layout';
import WorkspaceSettingsPage from '../src/app/workspace/settings/page';
import { WorkspaceShell } from '../src/components/workspaces/WorkspaceShell';
import { WorkspaceSections } from '../src/components/workspaces/WorkspaceSections';
import { User } from 'lucide-react';
import en from '../messages/en.json';
import hi from '../messages/hi.json';

const app = vi.hoisted(() => ({
  isAuthenticated: true,
  currentUserRole: 'employer',
  displayIdentity: null as { displayName?: string; avatarUrl?: string } | null,
  logout: vi.fn<(_all?: boolean) => Promise<void>>(),
  addToast: vi.fn(),
}));

vi.mock('../src/context/AppContext', () => ({ useApp: () => app }));
vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof React>()),
  useTransition: () => [false, (callback: () => void) => callback()],
}));
const navigation = vi.hoisted(() => ({ path: '/', push: vi.fn(), refresh: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => navigation.path,
  useRouter: () => ({ push: navigation.push, refresh: navigation.refresh }),
}));

function getText(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(getText).join('');
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) return getText(node.props.children);
  return '';
}

function findAction(node: React.ReactNode, label: string): (() => Promise<void>) | undefined {
  for (const child of React.Children.toArray(node)) {
    if (!React.isValidElement<{ children?: React.ReactNode; onClick?: () => Promise<void> }>(child))
      continue;
    if (child.type === 'button' && getText(child.props.children).trim() === label) return child.props.onClick;
    const nested = findAction(child.props.children, label);
    if (nested) return nested;
  }
  return undefined;
}

describe('AUTH-06 navigation', () => {
  afterEach(() => {
    navigation.path = '/';
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it.each(['en', 'hi'])('renders one seeker header with account access in %s', (locale) => {
    app.currentUserRole = 'jobseeker';
    navigation.path = locale === 'hi' ? '/hi/workspace' : '/workspace';
    const messages = locale === 'hi' ? hi : en;
    try {
      const html = renderToStaticMarkup(
        <NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC">
          <WorkspaceLayout>
            <SeekerShell activeTab="home" onSelectTab={() => {}}>
              <p>Feed</p>
            </SeekerShell>
          </WorkspaceLayout>
        </NextIntlClientProvider>,
      );
      expect(html.match(/<header/g)).toHaveLength(1);
      expect(html.match(/<main/g)).toHaveLength(1);
      expect(html).toContain(messages.Navigation.signOutAll);
      expect(html).toContain('href="' + navigation.path + '/settings"');
    } finally {
      app.currentUserRole = 'employer';
    }
  });

  it.each(['employer', 'institution'])(
    'avoids a second site header in the %s workspace',
    (role) => {
      app.currentUserRole = role;
      navigation.path = '/hi/workspace';
      const markup = renderToStaticMarkup(
        <NextIntlClientProvider locale="hi" messages={hi} timeZone="UTC">
          <WorkspaceLayout>
            <WorkspaceShell
              activeTab="overview"
              onSelectTab={vi.fn()}
              profile="profile"
              notifications="notifications"
              primary={[{ id: 'overview', label: hi.Navigation.myWorkspace, icon: User }]}
              more={[{ id: 'profile', label: hi.SeekerWorkspace.navProfile }]}
            >
              <p>Workspace content</p>
            </WorkspaceShell>
          </WorkspaceLayout>
        </NextIntlClientProvider>,
      );
      expect(markup.match(/<header/g)).toHaveLength(1);
      expect(markup).toContain(hi.Navigation.signOutAll);
      expect(markup).toContain('href="/hi/workspace/settings"');
      expect(markup).toContain('aria-current="page"');
      expect(markup).toContain('value="profile"');
      expect(markup).toContain('href="#workspace-main"');
      expect(markup).toContain('href="/hi/privacy"');
      app.currentUserRole = 'employer';
    },
  );

  it.each([
    ['msme_dept', 'msmeDept'],
    ['platform_admin', 'admin'],
  ] as const)(
    'shows workspace navigation, account controls and support for %s',
    (role, roleLabel) => {
      const originalRole = app.currentUserRole;
      app.currentUserRole = role;
      navigation.path = '/hi/workspace';
      try {
        const markup = renderToStaticMarkup(
          <NextIntlClientProvider locale="hi" messages={hi} timeZone="UTC">
            <WorkspaceLayout>
              <p>Workspace content</p>
            </WorkspaceLayout>
          </NextIntlClientProvider>,
        );
        expect(markup).toContain('href="#workspace-main"');
        expect(markup).toContain('<main id="workspace-main"');
        expect(markup).toMatch(
          /<a[^>]*(aria-current="page"[^>]*href="\/hi\/workspace"|href="\/hi\/workspace"[^>]*aria-current="page")/,
        );
        expect(markup).toContain(hi.Roles[roleLabel]);
        expect(markup).toContain(hi.Navigation.signOutAll);
        expect(markup).toContain('href="/hi/workspace/settings"');
        expect(markup).toContain('<footer');
        expect(markup).toContain('href="/hi/privacy"');
        expect(markup).toContain('href="mailto:help@jobsclick.live"');
      } finally {
        app.currentUserRole = originalRole;
      }
    },
  );

  it('offers localized language and privacy settings', () => {
    navigation.path = '/hi/workspace/settings';
    const markup = renderToStaticMarkup(
      <NextIntlClientProvider locale="hi" messages={hi} timeZone="UTC">
        <WorkspaceSettingsPage />
      </NextIntlClientProvider>,
    );
    expect(markup).toContain(hi.Navigation.displayLanguage);
    expect(markup).toContain('href="/hi/privacy"');
    expect(markup).toContain('href="/hi/workspace"');
  });

  it('renders every small-screen section option and selects the current one', () => {
    const markup = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
        <WorkspaceSections
          activeSection="profile"
          onChange={vi.fn()}
          sections={[
            { id: 'overview', label: 'Overview', icon: User },
            { id: 'profile', label: 'Profile', icon: User },
          ]}
        />
      </NextIntlClientProvider>,
    );
    expect(markup).toContain('<option value="overview">Overview</option>');
    expect(markup).toContain('<option value="profile" selected="">Profile</option>');
  });

  it('keeps the job filters and fragment when changing to Hindi', async () => {
    navigation.path = '/jobs';
    vi.stubGlobal('window', {
      location: { search: '?city=Pune&minPay=20000', hash: '#job-results' },
    });
    vi.stubGlobal('document', { cookie: '' });
    let switchLanguage: (() => Promise<void>) | undefined;
    function CaptureSwitcher() {
      const tree = LanguageSwitcher({});
      switchLanguage = findAction(tree, 'हिन्दी');
      return tree;
    }
    renderToStaticMarkup(
      <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
        <CaptureSwitcher />
      </NextIntlClientProvider>,
    );
    await switchLanguage!();
    expect(navigation.refresh).toHaveBeenCalled();
    expect(navigation.push).toHaveBeenCalledWith('/hi/jobs?city=Pune&minPay=20000#job-results');
  });

  it.each([
    ['en', en, 'Sign out of all devices'],
    ['hi', hi, 'सभी डिवाइस से साइन आउट करें'],
  ] as const)(
    'renders an all-device option alongside current-device sign-out in %s',
    (locale, messages, label) => {
      const markup = renderToStaticMarkup(
        <NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC">
          <Navbar />
        </NextIntlClientProvider>,
      );
      expect(markup).toContain(label);
      expect(markup).toContain(messages.Navigation.signOut);
      expect(markup).toContain(messages.Navigation.switchLanguageAria);
      expect(markup).toContain(messages.Navigation.switchLanguageLabel);
    },
  );

  it('requires confirmation for all devices and leaves single-device sign-out available', async () => {
    const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
    vi.stubGlobal('window', { confirm });
    const actions: Record<string, () => Promise<void>> = {};
    function findMenuProps(node: React.ReactNode): { onSignOut: () => Promise<void>; onSignOutAll: () => Promise<void> } | undefined {
      if (Array.isArray(node)) {
        for (const child of node) {
          const found = findMenuProps(child);
          if (found) return found;
        }
        return undefined;
      }
      if (!React.isValidElement(node)) return undefined;
      const props = node.props as { onSignOut?: () => Promise<void>; onSignOutAll?: () => Promise<void>; children?: React.ReactNode };
      if (typeof props.onSignOut === 'function' && typeof props.onSignOutAll === 'function') {
        return { onSignOut: props.onSignOut, onSignOutAll: props.onSignOutAll };
      }
      return findMenuProps(props.children);
    }
    function CaptureNavbar() {
      const tree = Navbar({});
      const menu = findMenuProps(tree);
      if (menu) {
        actions.current = menu.onSignOut;
        actions.all = menu.onSignOutAll;
      } else {
        actions.current = findAction(tree, en.Navigation.signOut)!;
        actions.all = findAction(tree, en.Navigation.signOutAll)!;
      }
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

  it('renders uploaded avatar image in Navbar when displayIdentity has avatarUrl', () => {
    const originalRole = app.currentUserRole;
    app.currentUserRole = 'jobseeker';
    app.displayIdentity = {
      displayName: 'Rahul Verma',
      avatarUrl: 'https://cdn.example.com/rahul.jpg',
    };
    try {
      const markup = renderToStaticMarkup(
        <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
          <Navbar />
        </NextIntlClientProvider>,
      );
      expect(markup).toContain('<img');
      expect(markup).toContain('src="https://cdn.example.com/rahul.jpg"');
      expect(markup).toContain('object-cover');
      expect(markup).toContain('alt=""');
    } finally {
      app.currentUserRole = originalRole;
      app.displayIdentity = null;
    }
  });

  it('falls back to displayName initial when avatarUrl is absent in Navbar', () => {
    const originalRole = app.currentUserRole;
    app.currentUserRole = 'jobseeker';
    app.displayIdentity = { displayName: 'Rahul Verma' };
    try {
      const markup = renderToStaticMarkup(
        <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
          <Navbar />
        </NextIntlClientProvider>,
      );
      expect(markup).not.toContain('<img');
      expect(markup).toContain('>R</span>');
    } finally {
      app.currentUserRole = originalRole;
      app.displayIdentity = null;
    }
  });

  it.each([
    ['jobseeker', 'J'],
    ['employer', 'E'],
    ['institution', 'I'],
  ] as const)(
    'falls back to role initial %s -> %s when displayIdentity is empty',
    (role, expected) => {
      const originalRole = app.currentUserRole;
      app.currentUserRole = role;
      app.displayIdentity = null;
      try {
        const markup = renderToStaticMarkup(
          <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
            <Navbar />
          </NextIntlClientProvider>,
        );
        expect(markup).not.toContain('<img');
        expect(markup).toContain(`>${expected}</span>`);
      } finally {
        app.currentUserRole = originalRole;
      }
    },
  );
});
