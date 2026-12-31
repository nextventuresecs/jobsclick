import { NextRequest, NextResponse } from 'next/server';
import { isProduction, isStrictEnv, getSessionCookieName } from '@indian-job-portal/validation/runtime-env';

const SESSION_COOKIE_NAME = getSessionCookieName();

const PROTECTED_PATH_PREFIXES = ['/workspace', '/company/bulk-onboard'];

function configuredOrigin(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (url.username || url.password || /[;']/.test(url.origin)) return undefined;
    if (url.protocol === 'https:' || (url.protocol === 'http:' && !isStrictEnv())) {
      return url.origin;
    }
  } catch {
    // Malformed configuration must not add sources to the browser policy.
  }
  return undefined;
}

const LOOPBACK_HOST_PATTERN = /^(?:127\.0\.0\.1|localhost)(?::\d{1,5})?$/i;

export function buildSafeRedirectUrl(
  req: NextRequest,
  targetPath: string,
  search = '',
): URL {
  const normalizedPath = `/${targetPath.replace(/^\/+/, '')}`;
  const safeSearch = search && search.startsWith('?') ? search : '';

  const fallbackOrigin = req.nextUrl.origin;
  const configuredOrigins = [
    configuredOrigin(process.env['NEXT_PUBLIC_APP_URL']),
    configuredOrigin(process.env['WEB_URL']),
    configuredOrigin(process.env['APP_URL']),
  ].filter((v): v is string => Boolean(v));

  let origin = fallbackOrigin;
  const rawHost = req.headers.get('host')?.trim();
  const rawForwardedHost = req.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const candidateHost = rawForwardedHost || rawHost;
  const rawProto = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  const proto = rawProto === 'https' ? 'https' : rawProto === 'http' ? 'http' : req.nextUrl.protocol === 'https:' ? 'https' : 'http';

  if (candidateHost) {
    if (!isStrictEnv() && LOOPBACK_HOST_PATTERN.test(candidateHost)) {
      origin = `${proto}://${candidateHost}`;
    } else if (configuredOrigins.includes(`${proto}://${candidateHost}`)) {
      origin = `${proto}://${candidateHost}`;
    } else if (configuredOrigins.length > 0 && configuredOrigins[0]) {
      origin = configuredOrigins[0];
    }
  } else if (configuredOrigins.length > 0 && configuredOrigins[0]) {
    origin = configuredOrigins[0];
  }

  const url = new URL(normalizedPath, origin);
  if (url.origin !== origin) {
    throw new Error('Redirect origin mismatch');
  }
  url.search = safeSearch;
  return url;
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const siteUrl = process.env['NEXT_PUBLIC_APP_URL'] || 'https://jobsclick.live';

  // 1. Strip spoofable identity headers from incoming client requests unconditionally
  const requestHeaders = new Headers(req.headers);
  requestHeaders.delete('x-user-id');
  requestHeaders.delete('x-user-role');
  requestHeaders.delete('x-user-status');

  const nonce = btoa(crypto.randomUUID());
  const connectSources = [
    "'self'",
    'https://lumberjack.razorpay.com',
    'https://api.razorpay.com',
    'https://*.supabase.co',
    'https://*.sentry.io',
    configuredOrigin(process.env.NEXT_PUBLIC_API_URL),
    configuredOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL),
  ].filter(Boolean).join(' ');
  const localSupabaseOrigins = isStrictEnv()
    ? []
    : ['http://127.0.0.1:54321', 'http://localhost:54321'];
  const imageSources = [
    "'self'",
    'data:',
    'blob:',
    'https:',
    configuredOrigin(process.env.NEXT_PUBLIC_API_URL),
    configuredOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL),
    configuredOrigin(process.env.SUPABASE_URL),
    ...localSupabaseOrigins,
  ].filter(Boolean).join(' ');
  const developmentScripts = process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : '';
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' https://checkout.razorpay.com https://challenges.cloudflare.com${developmentScripts}`,
    "worker-src 'self' blob:",
    "frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com https://challenges.cloudflare.com",
    `connect-src ${connectSources}`,
    `img-src ${imageSources}`,
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
  // Next.js reads the request policy when inserting nonces on framework scripts.
  requestHeaders.set('Content-Security-Policy', csp);

  function applySecurityHeaders(response: NextResponse): NextResponse {
    response.headers.set('Content-Security-Policy', csp);
    response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), interest-cohort=()');
    if (isProduction()) {
      response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
    } else {
      response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    }
    return response;
  }

  // 2. Enforce authentication gate on protected routes (strip locale prefix first)
  const localeMatch = pathname.match(/^\/(?:hi|en)(\/.*)?$/);
  const canonicalPathname = (localeMatch ? (localeMatch[1] || '/') : pathname).replace(/\/+$/, '') || '/';

  // Block design preview fixture route outside local development
  if (canonicalPathname === '/profile-design-preview' || canonicalPathname.startsWith('/profile-design-preview/')) {
    if (isStrictEnv() || isProduction()) {
      return applySecurityHeaders(new NextResponse(null, { status: 404 }));
    }
  }

  const isProtected = PROTECTED_PATH_PREFIXES.some(
    (prefix) => canonicalPathname === prefix || canonicalPathname.startsWith(`${prefix}/`)
  );

  const sessionCookie = req.cookies.get(SESSION_COOKIE_NAME)?.value;

  // Reject missing cookie or legacy unsigned token format at the edge
  const hasValidFormat =
    Boolean(sessionCookie) &&
    !sessionCookie!.startsWith('jwt_session_') &&
    sessionCookie!.split('.').length === 3;

  // The workspace page renders only the sign-in shell until session hydration succeeds.
  const isInstitutionSignIn = canonicalPathname === '/workspace'
    && req.nextUrl.searchParams.get('signIn') === 'institution';
  if (isProtected && !hasValidFormat && !isInstitutionSignIn) {
    const redirectBase = pathname === '/hi' || pathname.startsWith('/hi/') ? '/hi' : '/';
    const loginRedirectUrl = buildSafeRedirectUrl(req, redirectBase, '?authRequired=1');
    return applySecurityHeaders(NextResponse.redirect(loginRedirectUrl, 307));
  }

  // Bypass multilingual header generation for internal API and Next.js asset routes
  if (
    pathname === '/api' ||
    pathname.startsWith('/api/') ||
    pathname === '/_next' ||
    pathname.startsWith('/_next/') ||
    /^\/(?:hi|en)\/(?:api|_next)(?:\/|$)/.test(pathname)
  ) {
    const response = NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    });
    return applySecurityHeaders(response);
  }

  // Helper to generate SEO alternate Link header
  const getLinkHeader = (cleanPath: string) => {
    const canonicalPath = cleanPath === '/' ? '' : cleanPath;
    const enUrl = `${siteUrl}${canonicalPath || '/'}`;
    const hiUrl = `${siteUrl}/hi${canonicalPath}`;
    return `<${enUrl}>; rel="alternate"; hreflang="en", <${hiUrl}>; rel="alternate"; hreflang="hi", <${enUrl}>; rel="alternate"; hreflang="x-default"`;
  };

  // 3. Multilingual Hindi Routing: /hi and /hi/... (Ticket T-12 / Issue #35)
  // The path-only rewrite in next.config.js runs after these locale headers are set.
  const hiMatch = pathname.match(/^\/hi(?:\/(.*))?$/);
  if (hiMatch) {
    const rawSubPath = (hiMatch[1] || '').replace(/\/+$/, '');
    const cleanPath = rawSubPath ? `/${rawSubPath}` : '/';
    requestHeaders.set('x-locale', 'hi');
    requestHeaders.set('x-next-locale', 'hi');
    requestHeaders.set('x-clean-path', cleanPath);
    requestHeaders.set('x-original-pathname', pathname);

    const response = NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    });

    response.headers.set('Link', getLinkHeader(cleanPath));
    response.cookies.set('NEXT_LOCALE', 'hi', { path: '/', maxAge: 31536000, sameSite: 'lax' });
    return applySecurityHeaders(response);
  }

  // 4. /en or /en/... canonicalization redirect to non-prefixed English URLs
  const enMatch = pathname.match(/^\/en(?:\/(.*))?$/);
  if (enMatch) {
    const rawSubPath = (enMatch[1] || '').replace(/^\/+/, '').replace(/\/+$/, '');
    const cleanPath = rawSubPath ? `/${rawSubPath}` : '/';
    const redirectUrl = buildSafeRedirectUrl(req, cleanPath, req.nextUrl.search);
    const response = NextResponse.redirect(redirectUrl, 308);
    response.cookies.set('NEXT_LOCALE', 'en', { path: '/', maxAge: 31536000, sameSite: 'lax' });
    return applySecurityHeaders(response);
  }

  // 5. Default English / Non-prefixed routes
  const localeCookie = req.cookies.get('NEXT_LOCALE')?.value || 'en';
  requestHeaders.set('x-clean-path', pathname);
  requestHeaders.set('x-original-pathname', pathname);
  requestHeaders.set('x-locale', localeCookie);
  requestHeaders.set('x-next-locale', localeCookie);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  response.headers.set('Link', getLinkHeader(pathname));
  return applySecurityHeaders(response);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|images|templates).*)'],
};
