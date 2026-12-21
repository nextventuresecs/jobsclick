import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AuthModal } from '../src/components/auth/AuthModal';
import { LinkPhoneModal } from '../src/components/auth/LinkPhoneModal';
import InstitutionRegistration from '../src/app/institutions/register/page';
import AdminSignInPage, { metadata as adminSignInMetadata } from '../src/app/admin/sign-in/page';
import { registrationErrorKey } from '../src/app/institutions/register/registration-error';
import { NextIntlClientProvider } from 'next-intl';
import messages from '../messages/en.json';
import hindi from '../messages/hi.json';

const role = vi.hoisted(() => ({ current: 'job_seeker', modalOpen: true }));
function renderAuthModal() {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="en" timeZone="Asia/Kolkata" messages={messages}>
      <AuthModal />
    </NextIntlClientProvider>,
  );
}

// Mock next/navigation
vi.mock('next/navigation', () => ({
  usePathname: () => '/institutions/register',
  useRouter: () => ({
    push: vi.fn(),
  }),
}));

// Mock AppContext
vi.mock('@/context/AppContext', () => ({
  useAppContext: () => ({
    isAuthModalOpen: role.modalOpen,
    closeAuthModal: vi.fn(),
    authModalDefaultRole: role.current,
    refreshSession: vi.fn(),
    addToast: vi.fn(),
    user: { id: 'fixture-account', requiresPhoneLink: true },
  }),
}));

describe('AuthModal Turnstile Bot Challenge Integration (Hard Invariant #4)', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.restoreAllMocks();
    role.current = 'job_seeker';
    role.modalOpen = true;
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('offers only job seeker, employer, and institution in the main sign-in', () => {
    const html = renderAuthModal();

    expect(html.match(/role="radio"/g)).toHaveLength(3);
    expect(html).toContain('>Institution</span>');
    expect(html).toContain('>Job seeker</span>');
    expect(html).toContain('>Employer</span>');
    expect(html).not.toContain('Admin');
  });

  it('serves the standalone admin sign-in in English and Hindi with indexing disabled', () => {
    role.modalOpen = false;
    process.env.NEXT_PUBLIC_ENABLE_GOOGLE_LOGIN = 'true';
    expect(adminSignInMetadata.robots).toEqual({ index: false, follow: false });

    for (const [locale, catalog] of [['en', messages], ['hi', hindi]] as const) {
      const html = renderToStaticMarkup(
        <NextIntlClientProvider locale={locale} timeZone="Asia/Kolkata" messages={catalog}>
          <AdminSignInPage />
        </NextIntlClientProvider>,
      );
      expect(html).toContain('<main');
      expect(html).toContain(catalog.Auth.adminSignInTitle);
      expect(html).toContain(catalog.Auth.adminSignInHelp);
      expect(html).toContain(catalog.Auth.mobileNumber);
      expect(html).not.toContain(catalog.Auth.emailAddress);
      expect(html).not.toContain(catalog.Auth.continueGoogle);
      expect(html).not.toContain('role="radio"');
      expect(html).not.toContain('role="dialog"');
    }
  });

  it('renders localized mobile sign-in controls in Hindi', () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="hi" timeZone="Asia/Kolkata" messages={hindi}>
        <AuthModal />
      </NextIntlClientProvider>,
    );
    expect(html).toContain(hindi.Auth.mobileNumber);
    expect(html).toContain(hindi.Auth.institutionSendCode);
    expect(html).not.toContain('Get Verification Code');
  });

  it('opens institutional registration on the email step without a mobile field or tabs', () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="Asia/Kolkata" messages={messages}>
        <InstitutionRegistration />
      </NextIntlClientProvider>,
    );
    expect(html).toContain('Step 1 of 3');
    expect(html).toContain('<header');
    expect(html).toContain('<footer');
    expect(html).toContain('href="/workspace?signIn=institution"');
    expect(html).toContain(messages.InstitutionRegistration.fields.email);
    expect(html).toContain('name="email"');
    expect(html).not.toContain('name="phone"');
    expect(html).not.toContain('role="tab"');
  });

  it('distinguishes staging delivery failure from code, challenge, and rate-limit errors', () => {
    expect(registrationErrorKey(503, 'EMAIL_OTP_DELIVERY_FAILED', true, true)).toBe('stagingEmailFailed');
    expect(registrationErrorKey(503, 'EMAIL_OTP_DELIVERY_FAILED', true, false)).toBe('emailDeliveryFailed');
    expect(registrationErrorKey(400, 'OTP_CHALLENGE_FAILED', true, true)).toBe('securityFailed');
    expect(registrationErrorKey(400, 'OTP_CHALLENGE_FAILED', false, true)).toBe('invalidCode');
    expect(registrationErrorKey(429, null, true, true)).toBe('rateLimit');
  });

  it('explains delivery for email-only and existing mobile institution accounts', () => {
    role.current = 'institution';
    const html = renderAuthModal();
    expect(html).toContain(messages.Auth.registeredInstitutionEmail);
    expect(html).toContain(messages.Auth.institutionOtpConsent);
    expect(html).toContain(messages.Auth.institutionSendCode);
    expect(html).not.toContain(messages.Auth.emailConsent);
    expect(html).toContain('href="/institutions/register"');
  });

  it('renders Cloudflare Turnstile widget container when NEXT_PUBLIC_TURNSTILE_SITE_KEY is configured', () => {
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = '0x4AAAAAAABBBCCCDDDEEEFFF12345';
    (process.env as Record<string, string | undefined>)['NODE_ENV'] = 'production';
    process.env.APP_ENV = 'staging';

    const html = renderAuthModal();

    // Must render Turnstile container (default id for Turnstile component is cf-turnstile)
    expect(html).toContain('id="cf-turnstile"');
    expect(html).not.toContain(messages.Auth.securityVerificationUnavailable);
  });

  it('renders clear error banner in strict environment when NEXT_PUBLIC_TURNSTILE_SITE_KEY is missing', () => {
    delete process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
    (process.env as Record<string, string | undefined>)['NODE_ENV'] = 'production';
    delete process.env.APP_ENV;
    delete process.env.NEXT_PUBLIC_APP_ENV;

    const html = renderAuthModal();

    expect(html).toContain(messages.Auth.securityVerificationUnavailable);
    expect(html).not.toContain('id="cf-turnstile"');
  });

  it('renders test mode placeholder when in test environment without site key', () => {
    delete process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
    (process.env as Record<string, string | undefined>)['NODE_ENV'] = 'test';
    delete process.env.APP_ENV;
    delete process.env.NEXT_PUBLIC_APP_ENV;

    const html = renderAuthModal();

    expect(html).toContain('data-testid="turnstile-test-placeholder"');
  });

  it('renders a real Turnstile widget for phone linking with the configured site key', () => {
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = 'fixture-site-key';
    process.env.NEXT_PUBLIC_APP_ENV = 'staging';
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="Asia/Kolkata" messages={messages}>
        <LinkPhoneModal />
      </NextIntlClientProvider>,
    );

    expect(html).toContain('id="jc-link-phone-turnstile"');
    expect(html).toMatch(/<button[^>]+type="submit"[^>]+disabled=""/);
  });

  it('shows the unavailable state instead of rendering a phone-link challenge without a site key', () => {
    delete process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="Asia/Kolkata" messages={messages}>
        <LinkPhoneModal />
      </NextIntlClientProvider>,
    );

    expect(html).toContain(messages.Auth.securityVerificationUnavailable);
    expect(html).not.toContain('id="jc-link-phone-turnstile"');
  });
});
