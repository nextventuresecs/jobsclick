import { z } from 'zod';
import {
  safeBoolean,
  validateProductionJwtKey,
  validateSecretKey,
  validateStagingTripwire,
  validateRedisConfigMatrix,
  isStaging,
  getAppEnv,
} from '@indian-job-portal/validation';
import fs from 'node:fs';
import net from 'node:net';
import { paymentEnv, DUMMY } from './payment-env.js';

/** Cloudflare always-pass / always-fail test keys that must never reach production. */
const TURNSTILE_TEST_KEYS = new Set([
  '1x0000000000000000000000000000000AA',  // always passes
  '2x0000000000000000000000000000000AA',  // always blocks
  '3x0000000000000000000000000000000AA',  // always challenges (managed)
]);

const TURNSTILE_KEY_REGEX = /^0x[A-Za-z0-9_-]{20,}$/;
const PLACEHOLDER_REGEX = /change-?me|example|dummy|test|secret-key/i;

function isValidCidrOrIp(entry: string): boolean {
  const parts = entry.split('/');
  if (parts.length > 2) return false;
  const ip = parts[0] ?? '';
  const prefixStr = parts[1];
  const ipType = net.isIP(ip);
  if (ipType === 0) return false;
  if (prefixStr !== undefined) {
    if (!/^\d+$/.test(prefixStr)) return false;
    const prefix = Number(prefixStr);
    if (ipType === 4 && (prefix < 0 || prefix > 32)) return false;
    if (ipType === 6 && (prefix < 0 || prefix > 128)) return false;
  }
  return true;
}

// safeBoolean imported from @indian-job-portal/validation

const baseSchema = z.object({
  NODE_ENV: z.string().default('development'),
  APP_ENV: z.string().optional(),
  STAGING_PROJECT_REF: z.string().optional(),
  GOOGLE_CALLBACK_URL: z.string().optional(),
  NEXT_PUBLIC_ENABLE_GOOGLE_LOGIN: safeBoolean,
  PORT: z.coerce.number().default(3001),
  DATABASE_URL: z.string().optional(),
  REDIS_URL: z.string().optional(),
  REDIS_URL_BULLMQ: z.string().optional(),
  REDIS_URL_AUTH: z.string().optional(),
  REDIS_URL_CACHE: z.string().optional(),
  REDIS_RESOURCE_ID_BULLMQ: z.string().optional(),
  REDIS_RESOURCE_ID_AUTH: z.string().optional(),
  REDIS_RESOURCE_ID_CACHE: z.string().optional(),
  CACHE_ENABLED: safeBoolean.default(false),
  CACHE_REFERENCE_ENABLED: safeBoolean.default(false),
  CACHE_PUBLIC_JOBS_ENABLED: safeBoolean.default(false),
  CACHE_PUBLIC_PROFILES_ENABLED: safeBoolean.default(false),
  CACHE_EMPLOYER_DASHBOARD_ENABLED: safeBoolean.default(false),
  CACHE_OP_TIMEOUT_MS: z.coerce.number().int().min(50).max(1000).default(200),
  CACHE_MAX_PAYLOAD_BYTES: z.coerce.number().int().min(1024).max(1048576).default(262144),
  SENTRY_DSN: z.string().optional(),
  // QStash — optional in dev/test (mocked), required in production
  QSTASH_TOKEN: z.string().optional(),
  QSTASH_CURRENT_SIGNING_KEY: z.string().optional(),
  QSTASH_NEXT_SIGNING_KEY: z.string().optional(),
  QSTASH_URL: z.string().optional(),
  // API & Web URLs
  API_URL: z.string().optional(),
  WEB_URL: z.string().optional(),
  APP_URL: z.string().default('http://localhost:3000'),
  EMAIL_FROM: z.string().default('JobsClick <notifications@example.com>'),
  STORAGE_PUBLIC_URL: z.string().default('http://localhost:54321/storage/v1/object/public'),
  SENTRY_ENVIRONMENT: z.string().optional(),
  // Supabase — needed for storage (CSV uploads) and DB access
  SUPABASE_URL: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  SUPABASE_ANON_KEY: z.string().optional(),
  SUPABASE_JWKS_URL: z.string().optional(),
  // Turnstile, SMS, Email
  TURNSTILE_SECRET_KEY: z.string().optional(),
  MSG91_AUTH_KEY: z.string().optional(),
  MSG91_SENDER_ID: z.string().default('JOBSCK'),
  MSG91_OTP_TEMPLATE_ID: z.string().optional(),
  MSG91_OTP_TEMPLATE_ID_HI: z.string().optional(),
  MSG91_INVITE_TEMPLATE_ID: z.string().optional(),
  MSG91_INVITE_TEMPLATE_ID_HI: z.string().optional(),
  STAGING_SMS_ALLOWLIST: z.string().optional(),
  STAGING_EMAIL_ALLOWLIST: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  // Authentication & Administrative Security
  JWT_SECRET: z.string().optional(),
  JWT_PREVIOUS_SECRET: z.string().optional(),
  JWT_ACCESS_TOKEN_TTL_MINUTES: z.coerce.number().min(1).max(60).default(30),
  OTP_PEPPER: z.string().optional(),
  ADMIN_DASHBOARD_SECRET: z.string().optional(),
  // SMS gateway mode
  SMS_GATEWAY_MODE: z.literal('live').optional(),
  // Razorpay Payment Gateway (WAL-03)
  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
  // Resume Pro one-time payment price (integer paise, server config only)
  RESUME_PRO_PRICE_PAISE: z.coerce.number().int().positive().default(9900),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(1),
  // Feature Flags (PRN-06: Scope Isolation for P2/P3 Modules)
  ENABLE_P2_PAYMENTS: safeBoolean,
  ENABLE_P2_WALLET_RECHARGE: safeBoolean,
  ENABLE_P2_PLACEMENT_PIPELINE: safeBoolean,
  ENABLE_P2_FEATURED_PROMOTIONS: safeBoolean,
  ENABLE_P2_JOB_ALERTS: safeBoolean,
  ENABLE_P2_MSME_BROADCAST: safeBoolean,
  // Rollout Controls & Kill-Switches (Module 4)
  WALLET_ENABLED: safeBoolean,
  SPONSORSHIP_ENABLED: safeBoolean,
  // Dev/test-only flags — must be unset in production / staging
  USE_MOCK_REDIS: z.string().optional(),
  USE_JSON_STORE: z.string().optional(),
  VITEST: z.string().optional(),
  // Redis TLS opt-out (production only, explicit)
  REDIS_ALLOW_PLAINTEXT: z.string().optional(),
  // Test-mode host gate options
  TEST_ALLOWED_HOSTS: z.string().optional(),
  // Reverse Proxy & Cloudflare network hardening (AUTH-03, PR #97 B4)
  TRUSTED_PROXY_CIDRS: z.string().optional(),
  CF_ORIGIN_LOCKED: safeBoolean,
  DB_ALLOW_INSECURE_TLS: z.string().optional(),
  // OTP rate limit thresholds (AUTH-03)
  // Bounded coerced ints: cooldown 30-600s, ip/hour 1-10000, ip_phone/day 1-100, phone/day 1-50
  OTP_COOLDOWN_SEC: z.coerce.number().int().min(30).max(600).default(60),
  OTP_IP_PER_HOUR: z.coerce.number().int().min(1).max(10000).default(200),
  OTP_IP_PHONE_PER_DAY: z.coerce.number().int().min(1).max(100).default(5),
  OTP_PHONE_PER_DAY: z.coerce.number().int().min(1).max(50).default(10),
  OTP_VERIFY_IP_PER_HOUR: z.coerce.number().int().min(1).max(1000).default(30),
}).passthrough();

export type EnvConfig = z.infer<typeof baseSchema>;

/**
 * Strict environment check: unset NODE_ENV counts as strict.
 * Only 'development' and 'test' are non-strict.
 */
export function isStrictEnv(rawNodeEnv?: string): boolean {
  const env = rawNodeEnv !== undefined ? rawNodeEnv.trim().toLowerCase() : (process.env['NODE_ENV'] ?? '').trim().toLowerCase();
  return env !== 'development' && env !== 'test';
}

/**
 * Validates and returns the parsed environment.
 * Accepts an optional `overrides` map so callers and tests can validate in isolation.
 */
export function validateEnv(overrides?: Record<string, string | undefined>): EnvConfig {
  if (!overrides) {
    const rawNodeEnv = (process.env['NODE_ENV'] ?? '').trim().toLowerCase();
    if (rawNodeEnv !== 'production' && (rawNodeEnv === 'development' || rawNodeEnv === 'test') && typeof process.loadEnvFile === 'function') {
      const candidates = ['.env.local', '../../.env.local', '.env', '../../.env'];
      for (const file of candidates) {
        if (fs.existsSync(file)) {
          try {
            process.loadEnvFile(file);
            break;
          } catch {
            // Ignore formatting errors
          }
        }
      }
    }
  }

  const rawSource = overrides ?? process.env;
  const rawNodeEnv = (rawSource['NODE_ENV'] ?? '').trim().toLowerCase();
  const appEnv = getAppEnv(rawSource);
  const isDevOrTest = appEnv === 'development' || appEnv === 'test';

  // ── Universal mandatory auth secrets across ALL environments (Spec 0) ──
  const universalErrors: string[] = [];
  const otpPepper = rawSource['OTP_PEPPER'];
  if (!otpPepper || otpPepper.trim().length === 0) {
    universalErrors.push('OTP_PEPPER must be set in all environments');
  } else if (otpPepper.trim().length < 32) {
    universalErrors.push('OTP_PEPPER must be at least 32 characters in all environments');
  }

  const turnstileKey = rawSource['TURNSTILE_SECRET_KEY'];
  if (!turnstileKey || !turnstileKey.trim()) {
    universalErrors.push('TURNSTILE_SECRET_KEY must be set in all environments');
  }

  const msg91Key = rawSource['MSG91_AUTH_KEY'];
  if (!msg91Key || !msg91Key.trim()) {
    universalErrors.push('MSG91_AUTH_KEY must be set in all environments');
  }

  // Reject dummy/placeholder Razorpay keys in dev/test mode if supplied
  if (isDevOrTest) {
    const paymentKeys = [
      'RAZORPAY_KEY_ID',
      'RAZORPAY_KEY_SECRET',
      'RAZORPAY_WEBHOOK_SECRET',
    ] as const;
    for (const key of paymentKeys) {
      const val = rawSource[key];
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        if (DUMMY.test(String(val))) {
          universalErrors.push(`Payment configuration error: ${key}: dummy or placeholder values are rejected`);
        }
      }
    }
  }

  if (universalErrors.length > 0) {
    throw new Error(
      `Unsafe configuration for ${rawSource['NODE_ENV'] || 'production'}:\n${universalErrors.map((e) => `  - ${e}`).join('\n')}`,
    );
  }

  // ── Production / Staging guards (Evaluated on RAW source before Zod defaults) ──
  if (!isDevOrTest) {
    const errors: string[] = [];

    // Staging prod-copy tripwire (must fail boot if prod ref, live rzp key, prod domain, empty sentry, or bad google callback)
    if (isStaging(rawSource)) {
      const tripwireErrors = validateStagingTripwire(rawSource, { requireDatabaseUrl: true });
      errors.push(...tripwireErrors);
    }

    // DATABASE_URL: raw required, reject localhost/127.0.0.1, reject postgres:postgres
    const dbUrlRaw = rawSource['DATABASE_URL'];
    if (!dbUrlRaw || !dbUrlRaw.trim()) {
      errors.push('DATABASE_URL must be set on raw environment');
    } else {
      try {
        const parsedDb = new URL(dbUrlRaw);
        const host = parsedDb.hostname.toLowerCase();
        if (host === 'localhost' || host === '127.0.0.1' || host === '::1') {
          errors.push('DATABASE_URL must not point to localhost or 127.0.0.1 in production/staging');
        }
        if (parsedDb.username === 'postgres' && parsedDb.password === 'postgres') {
          errors.push('DATABASE_URL must not use default postgres:postgres credentials in production/staging');
        }
      } catch {
        if (dbUrlRaw.includes('localhost') || dbUrlRaw.includes('127.0.0.1')) {
          errors.push('DATABASE_URL must not point to localhost in production/staging');
        }
        if (dbUrlRaw.includes('postgres:postgres')) {
          errors.push('DATABASE_URL must not use default postgres:postgres credentials in production/staging');
        }
      }
      if (dbUrlRaw === 'dummy-service-role-key' || dbUrlRaw.toLowerCase().includes('dummy')) {
        errors.push('DATABASE_URL must not contain dummy or placeholder values');
      }
    }

    // Effective Redis validation (INFRA-02: validates REDIS_URL_BULLMQ, REDIS_URL_AUTH, TLS, localhost, isolation)
    const redisErrors = validateRedisConfigMatrix(rawSource, {
      requireBullmq: true,
      requireAuth: true,
    });
    errors.push(...redisErrors);

    if (rawSource['DB_ALLOW_INSECURE_TLS'] === '1' || rawSource['DB_ALLOW_INSECURE_TLS'] === 'true') {
      errors.push('DB_ALLOW_INSECURE_TLS is strictly forbidden in production/staging. Insecure TLS override flags are rejected.');
    }

    // SUPABASE_URL: raw required
    const supabaseUrlRaw = rawSource['SUPABASE_URL'];
    if (!supabaseUrlRaw || !supabaseUrlRaw.trim()) {
      errors.push('SUPABASE_URL must be set on raw environment');
    }

    // JWT_SECRET: exactly 64 hex characters, decodes to 32 bytes (256-bit requirement), generated via CSPRNG
    const jwt = rawSource['JWT_SECRET'];
    const jwtErr = validateProductionJwtKey('JWT_SECRET', jwt);
    if (jwtErr) {
      errors.push(jwtErr);
    }

    // JWT_PREVIOUS_SECRET: optional zero-downtime key rotation secret (verified only, never used for signing)
    const prevJwt = rawSource['JWT_PREVIOUS_SECRET'];
    if (prevJwt !== undefined && prevJwt !== '') {
      const prevJwtErr = validateProductionJwtKey('JWT_PREVIOUS_SECRET', prevJwt);
      if (prevJwtErr) {
        errors.push(prevJwtErr);
      }
      if (jwt && prevJwt === jwt) {
        errors.push('JWT_PREVIOUS_SECRET must not be identical to JWT_SECRET');
      }
    }

    // OTP_PEPPER: minimum 32 chars, no placeholders (general secret key requirement)
    const pepper = rawSource['OTP_PEPPER'];
    const pepperErr = validateSecretKey('OTP_PEPPER', pepper, 32);
    if (pepperErr) {
      errors.push(pepperErr);
    }

    // ADMIN_DASHBOARD_SECRET: mandatory dedicated secret in production/staging (min 32 chars, no placeholders)
    const adminDashboardSecret = rawSource['ADMIN_DASHBOARD_SECRET'];
    const adminErr = validateSecretKey('ADMIN_DASHBOARD_SECRET', adminDashboardSecret, 32);
    if (adminErr) {
      errors.push(adminErr);
    }
    if (adminDashboardSecret && jwt && adminDashboardSecret === jwt) {
      errors.push('ADMIN_DASHBOARD_SECRET must not be identical to JWT_SECRET');
    }
    if (adminDashboardSecret && pepper && adminDashboardSecret === pepper) {
      errors.push('ADMIN_DASHBOARD_SECRET must not be identical to OTP_PEPPER');
    }

    // CF_ORIGIN_LOCKED: mandatory in production/staging. Cannot be missing, empty, or malformed.
    const cfOriginRaw = rawSource['CF_ORIGIN_LOCKED'];
    if (cfOriginRaw === undefined || cfOriginRaw === null || (typeof cfOriginRaw === 'string' && cfOriginRaw.trim() === '')) {
      errors.push('CF_ORIGIN_LOCKED must be explicitly set to true or false in production/staging');
    } else if (typeof cfOriginRaw === 'string') {
      const lower = cfOriginRaw.trim().toLowerCase();
      if (lower !== 'true' && lower !== '1' && lower !== 'false' && lower !== '0') {
        errors.push("CF_ORIGIN_LOCKED has invalid boolean value: must be 'true', 'false', '1', or '0'");
      }
    }

    // JWT_SECRET !== OTP_PEPPER
    if (jwt && pepper && jwt === pepper) {
      errors.push('JWT_SECRET and OTP_PEPPER must not be identical');
    }

    // SMS_GATEWAY_MODE must be 'live'
    if (rawSource['SMS_GATEWAY_MODE'] !== 'live') {
      errors.push("SMS_GATEWAY_MODE must be 'live' in production/staging");
    }

    // MSG91_AUTH_KEY: required, non-dummy
    const msg91 = rawSource['MSG91_AUTH_KEY'];
    if (!msg91 || !msg91.trim() || PLACEHOLDER_REGEX.test(msg91)) {
      errors.push('MSG91_AUTH_KEY must be set and not a placeholder/dummy value in production/staging');
    }

    // TURNSTILE_SECRET_KEY: must be set, match /^0x[A-Za-z0-9_-]{20,}$/, and not Cloudflare test key
    const turnstile = rawSource['TURNSTILE_SECRET_KEY'];
    if (!turnstile || !turnstile.trim()) {
      errors.push('TURNSTILE_SECRET_KEY must be set in production/staging');
    } else if (TURNSTILE_TEST_KEYS.has(turnstile) || !TURNSTILE_KEY_REGEX.test(turnstile)) {
      errors.push('TURNSTILE_SECRET_KEY must match /^0x[A-Za-z0-9_-]{20,}$/ and not be a Cloudflare test key');
    }

    // SUPABASE_SERVICE_ROLE_KEY: required, no placeholders
    const sRole = rawSource['SUPABASE_SERVICE_ROLE_KEY'];
    if (!sRole || !sRole.trim() || PLACEHOLDER_REGEX.test(sRole)) {
      errors.push('SUPABASE_SERVICE_ROLE_KEY must be set and not a placeholder/dummy value in production/staging');
    }

    // Dev/test-only flags must be unset
    if (rawSource['USE_MOCK_REDIS']) {
      errors.push('USE_MOCK_REDIS must not be set in production/staging');
    }
    if (rawSource['VITEST']) {
      errors.push('VITEST must not be set in production/staging');
    }
    if (rawSource['USE_JSON_STORE']) {
      errors.push('USE_JSON_STORE must not be set in production/staging');
    }

    // JOB-05 (P2): block enabling featured promotions until public.search_jobs supports p_employment_type
    const featuredPromotionsRaw = rawSource['ENABLE_P2_FEATURED_PROMOTIONS']?.trim().toLowerCase();
    if (featuredPromotionsRaw === 'true' || featuredPromotionsRaw === '1') {
      errors.push(
        'ENABLE_P2_FEATURED_PROMOTIONS cannot be enabled until public.search_jobs supports p_employment_type',
      );
    }

    // WEB_URL: required in production/staging, must not point to localhost, must use HTTPS
    const webUrl = rawSource['WEB_URL'];
    if (!webUrl || !webUrl.trim()) {
      errors.push('WEB_URL must be set in production/staging');
    } else {
      try {
        const parsedWeb = new URL(webUrl);
        const host = parsedWeb.hostname.toLowerCase();
        if (host === 'localhost' || host === '127.0.0.1' || host === '::1') {
          errors.push('WEB_URL must not point to localhost in production/staging');
        }
        if (!webUrl.startsWith('https://')) {
          errors.push(`WEB_URL must use HTTPS in production. Got: ${webUrl}`);
        }
      } catch {
        if (webUrl.includes('localhost') || webUrl.includes('127.0.0.1')) {
          errors.push('WEB_URL must not point to localhost in production/staging');
        } else {
          errors.push('WEB_URL has invalid URL format');
        }
      }
    }

    // APP_URL: required in production/staging; must use HTTPS
    const appUrlRaw = rawSource['APP_URL'];
    if (!appUrlRaw || !appUrlRaw.trim()) {
      errors.push('APP_URL must be set on raw environment in production/staging');
    } else if (!appUrlRaw.startsWith('https://')) {
      errors.push('APP_URL must use HTTPS in production/staging');
    }

    // EMAIL_FROM: required in production/staging
    const emailFromRaw = rawSource['EMAIL_FROM'];
    if (!emailFromRaw || !emailFromRaw.trim()) {
      errors.push('EMAIL_FROM must be set on raw environment in production/staging');
    }

    // STORAGE_PUBLIC_URL: required in production/staging; must use HTTPS
    const storagePublicUrlRaw = rawSource['STORAGE_PUBLIC_URL'];
    if (!storagePublicUrlRaw || !storagePublicUrlRaw.trim()) {
      errors.push('STORAGE_PUBLIC_URL must be set on raw environment in production/staging');
    } else if (!storagePublicUrlRaw.startsWith('https://')) {
      errors.push('STORAGE_PUBLIC_URL must use HTTPS in production/staging');
    }

    // API_URL HTTPS check in production
    const apiUrl = rawSource['API_URL'];
    if (apiUrl && !apiUrl.startsWith('https://')) {
      errors.push(`API_URL must use HTTPS in production. Got: ${apiUrl}`);
    }

    // QStash consistency check: if enabled or partially configured in production/staging,
    // require complete non-placeholder signing & publish configuration + HTTPS API_URL.
    const qstashToken = rawSource['QSTASH_TOKEN']?.trim();
    const qstashCurrKey = rawSource['QSTASH_CURRENT_SIGNING_KEY']?.trim();
    const qstashNextKey = rawSource['QSTASH_NEXT_SIGNING_KEY']?.trim();
    const qstashEnabled = rawSource['ENABLE_QSTASH'] === 'true' || Boolean(qstashToken) || Boolean(qstashCurrKey);
    if (qstashEnabled) {
      if (!qstashToken || PLACEHOLDER_REGEX.test(qstashToken)) {
        errors.push('QSTASH_TOKEN must be set and not a placeholder in production/staging when QStash is configured');
      }
      if (!qstashCurrKey || PLACEHOLDER_REGEX.test(qstashCurrKey)) {
        errors.push('QSTASH_CURRENT_SIGNING_KEY must be set and not a placeholder in production/staging when QStash is configured');
      }
      if (!qstashNextKey || PLACEHOLDER_REGEX.test(qstashNextKey)) {
        errors.push('QSTASH_NEXT_SIGNING_KEY must be set and not a placeholder in production/staging when QStash is configured');
      }
      if (!apiUrl || !apiUrl.startsWith('https://')) {
        errors.push('API_URL must be set to an HTTPS origin when QStash is configured');
      }
    }

    // Boot-time guard: QStash test-bypass must be impossible when APP_ENV is staging or production (INFRA-06)
    if (rawNodeEnv === 'test') {
      errors.push(`NODE_ENV=test cannot be combined with APP_ENV=${appEnv} in strict environments`);
    }

    // TRUSTED_PROXY_CIDRS: required in production/staging; must be valid CIDRs and reject 0.0.0.0/0 & ::/0
    const trustedProxiesRaw = rawSource['TRUSTED_PROXY_CIDRS'];
    if (!trustedProxiesRaw || !trustedProxiesRaw.trim()) {
      errors.push('TRUSTED_PROXY_CIDRS must be set in production/staging');
    } else {
      const cidrEntries = trustedProxiesRaw.split(',').map((s) => s.trim()).filter(Boolean);
      if (cidrEntries.length === 0) {
        errors.push('TRUSTED_PROXY_CIDRS must contain at least one valid CIDR or IP in production/staging');
      }
      for (const entry of cidrEntries) {
        if (entry === '0.0.0.0/0' || entry === '::/0') {
          errors.push(`TRUSTED_PROXY_CIDRS must not allow all addresses (${entry}) in production/staging`);
        } else if (!isValidCidrOrIp(entry)) {
          errors.push(`TRUSTED_PROXY_CIDRS contains invalid CIDR or IP: "${entry}" in production/staging`);
        }
      }
    }

    // TRUST_PROXY_HOPS must be explicitly configured in production/staging (#133)
    const rawHops = rawSource['TRUST_PROXY_HOPS'];
    if (rawHops === undefined || rawHops === null || String(rawHops).trim() === '') {
      errors.push('TRUST_PROXY_HOPS must be explicitly set (0-5) in production/staging');
    }

    // Razorpay Payment Configuration (WAL-03)
    const paymentCheck = paymentEnv.safeParse({
      RAZORPAY_KEY_ID: rawSource['RAZORPAY_KEY_ID'],
      RAZORPAY_KEY_SECRET: rawSource['RAZORPAY_KEY_SECRET'],
      RAZORPAY_WEBHOOK_SECRET: rawSource['RAZORPAY_WEBHOOK_SECRET'],
      TRUST_PROXY_HOPS: rawSource['TRUST_PROXY_HOPS'] ?? 1,
      NODE_ENV: rawSource['NODE_ENV'] ?? 'production',
      APP_ENV: rawSource['APP_ENV'],
    });
    if (!paymentCheck.success) {
      for (const issue of paymentCheck.error.issues) {
        errors.push(`Payment configuration error: ${issue.path.join('.')}: ${issue.message}`);
      }
    }

    if (errors.length > 0) {
      throw new Error(
        `Unsafe configuration for ${rawSource['NODE_ENV'] || 'production'}:\n${errors.map((e) => `  - ${e}`).join('\n')}`,
      );
    }
  }

  // Parse environment with Zod Schema
  const result = baseSchema.safeParse(rawSource);
  if (!result.success) {
    console.error('Invalid API Environment Variables:', result.error.format());
    throw new Error('Environment variable validation failed');
  }

  const env = result.data;

  // ── Test-mode safety gate: hostnames must parse with new URL() and reside in allowed local hosts ──
  if (rawNodeEnv === 'test') {
    const customAllowed = (rawSource['TEST_ALLOWED_HOSTS'] ?? '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const allowedHosts = new Set(['localhost', '127.0.0.1', '::1', '[::1]', 'host.docker.internal', ...customAllowed]);

    const targetUrlVars = [
      'DATABASE_URL',
      'REDIS_URL',
      'SUPABASE_URL',

    ] as const;

    for (const varName of targetUrlVars) {
      const val = rawSource[varName];
      if (val && typeof val === 'string' && val.trim()) {
        try {
          const parsed = new URL(val);
          const hostname = parsed.hostname.toLowerCase();
          if (!allowedHosts.has(hostname)) {
            throw new Error(`${varName} must point to a local host in test mode (got: ${hostname})`);
          }
        } catch (err) {
          if (err instanceof Error && err.message.includes('must point to a local host')) {
            throw err;
          }
          throw new Error(`${varName} is an invalid URL format in test mode`);
        }
      }
    }
  }

  return env;
}
