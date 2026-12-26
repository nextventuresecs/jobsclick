# Module 4 Payment System — Test Matrix

| Phase / Area | Test Case | Status | Evidence |
|---|---|---|---|
| **Phase 1: Code Audit** | | | |
| Order creation | Server-side amount/currency only (`CREDIT_PACKS`, `computeSponsorshipQuote`), client cannot set price/credits/user | **PASS** (recharge & sponsorship); **FAIL** (`unlock-contact` / `feature-job` client `cost`) | `apps/api/src/wallet/payment.service.ts:73-158`; `sponsorship.service.ts:172-257`; `packages/validation/src/wallet.ts:14-22` (PAY-02) |
| Signature verification | Raw body HMAC-SHA256, constant-time `timingSafeEqual`, separate webhook vs API key secret | **PASS** | `apps/api/src/wallet/razorpay-signature.ts:8-32`; `razorpay.webhook.ts:44-69`; `audit-tests/payments-audit.spec.ts` #1 |
| Idempotency | Duplicate webhook (`webhook_events`), duplicate verify (`rpc_settle_payment` `FOR UPDATE`), unique constraints | **PASS** (DB RPC); **FAIL** (webhook synchronous instead of queued) | `supabase/migrations/20261121000300_wallet_settlement.sql:65-94`; `apps/api/src/wallet/razorpay.webhook.ts:143` (PAY-09) |
| Webhook handling | Captured, order.paid, failed, refund.processed, dispute.created; unknown safe; queue/DLQ | **PARTIAL FAIL** | Handles captured/order.paid/failed/refund.processed/payment.refunded/dispute.created; synchronous (no queue/DLQ); `seedPayment` stub in prod; `eventId` bug on dispute (`razorpay.webhook.ts:127-141, 245`) |
| Ledger integrity | Append-only triggers, balance derived via `rpc_get_balance`, no double-spend under concurrency | **FAIL** | Triggers block UPDATE/DELETE (`20261017000000:12-31`), `rpc_charge_application` & `unlock_contact_with_ledger` use advisory locks, **BUT** `atomicDeduct` (`credit-ledger.repository.ts:204-241`) has TOCTOU double-spend (PAY-01) |
| Money handling | Integer paise, GST split (CGST+SGST vs IGST), tier boundaries (`2000/2001`, `10000/10001`) | **PASS** | `packages/validation/src/wallet.ts:221-261, 362-389`; `audit-tests/payments-audit.spec.ts` #2, #8 |
| Sponsorship logic | Tier selection, `max(enrolled, declared, 1)`, 1 active grant/inst, rate config | **PASS** (tier/cap); **FAIL** (no admin tier rate config) | `apps/api/src/wallet/sponsorship.service.ts:145-185`; `SPONSORSHIP_TIERS` hardcoded in `wallet.ts:167-193` |
| Authorization / IDOR | Owner-bound verify (404), scoped invoice/sponsorship queries, admin guards | **PASS** | `wallet.controller.ts:110-114`; `payment.repository.ts:99-116`; `sponsorship.service.ts:57-81` |
| DB security | Deny-all RLS on `public` payment tables, `SECURITY DEFINER` restricted to `service_role` | **PASS** (with minor P2 hardening) | `docs/audits/payments/evidence/supabase-sql-verification.md` (PAY-12: `unlock_contact_with_ledger` `search_path` + `NOT VALID` checks) |
| Secrets / PII | No `rzp_live_*` in repo; card data never hits server; audit logs append-only | **PASS** (repo); **UNVERIFIED** (Railway env vars) | Repo scan for `rzp_live_` clean; Railway MCP returned `oauth2: invalid_grant` |
| Reconciliation | Worker reconciles stuck `created` orders & expires 48h orders | **FAIL** | `reconcile.processor.ts:181-195` and `expire-orders.processor.ts:84-98` use `listOrderPayments() => []` stub (PAY-04) |
| **Phase 2: Runtime Functional Tests (Staging)** | | | |
| A. Happy paths | Employer/seeker recharge, sponsorship purchase, invoice download, balance update | **BLOCKED** | Staging `ENABLE_P2_PAYMENTS` and `ENABLE_P2_WALLET_RECHARGE` are inactive (`404 FEATURE_DISABLED` in `evidence/staging-probes.txt`); Invoice URL also broken in code (PAY-05) |
| B. Failure paths | Failed/cancelled checkout, network drop, insufficient balance | **BLOCKED** (live staging); **PASS** (code review of `useRazorpayCheckout.ts`) | Staging flags disabled; `useRazorpayCheckout.ts:270-350` handles `ondismiss`, `payment.failed`, `pending_long` |
| C. Webhook tests | Replay 5x, out-of-order, invalid sig, tampered amount, delayed webhook | **BLOCKED** (live staging) | `POST /webhooks/razorpay` returned `404 FEATURE_DISABLED` on staging (`evidence/staging-probes.txt`) |
| D. Concurrency | 20 parallel spends on balance of 1 action; double-click Pay | **FAIL** (`featureJob` TOCTOU); **PASS** (`useRazorpayCheckout` `isExecutingRef`) | `audit-tests/payments-audit.spec.ts` #4 proves `atomicDeduct` TOCTOU (`-190` balance); `useRazorpayCheckout.ts:206` blocks double click |
| E. Credit rules | 10 free apps, 11th blocked, sponsored free, 12-mo expiry, tier boundaries | **FAIL** (12-mo expiry missing); **PASS** (tier math & RPC logic) | `rpc_charge_application` handles 10 free + sponsored; 12-mo expiry unimplemented (PAY-03) |
| F. Refund / dispute | Razorpay dashboard refund -> ledger reversal & UI | **BLOCKED** (live staging); **PASS** (DB RPC review) | `20261121000500_refunds_invoices.sql:95-266` handles pro-rata clawback & seat revocation; UI has no refund/history view (PAY-10) |
| G. Invoices | Gapless numbering, GST fields, PDF generation | **PARTIAL FAIL** | `rpc_issue_invoice` & `InvoiceOutboxService` gapless + `@react-pdf/renderer`; `RechargeModal` HTML download broken + XSS (PAY-05) |
| H. Admin | Change credit costs / tier rates, audited, future-only | **FAIL** | `PUT /wallet/costs` is in-memory only and unaudited (PAY-07); no tier rate admin API/UI |
| **Phase 3: UI/UX Audit (Browser)** | | | |
| Live Browser Screenshots | Desktop & mobile (`360x800`) EN/HI payment screens | **BLOCKED** | `chrome_devtools` MCP `take_screenshot`/`take_snapshot`/`navigate_page` disabled in this session; staging `ENABLE_P2_PAYMENTS=false` |
| Static UI/UX & i18n Audit | Price+GST clarity, tap targets, error copy, Hindi keys, history/invoice screens | **PARTIAL FAIL** | 53/53 wallet & 49/49 sponsorship HI keys present; raw error codes in UI, small tap target in `EmployerHeader`, missing history/invoice UI (PAY-10, PAY-11) |
| **Phase 4: Security** | | | |
| IDOR / Amount Tampering / Auth | Unauthenticated `/wallet/balance` (401), `/api/wallet/balance` (401), DTO mass-assignment | **PASS** (auth 401); **FAIL** (`cost` tampering) | `evidence/staging-probes.txt`; `audit-tests/payments-audit.spec.ts` #3 (PAY-02) |
| **Phase 5: Resilience** | | | |
| Queue retry / DLQ / Restart | Invoice outbox `FOR UPDATE SKIP LOCKED` + 5-attempt alert; Webhook queuing; API restart cost persistence | **PARTIAL FAIL** | Invoice outbox is resilient (`invoice-outbox.processor.ts:276-302`); webhooks are synchronous (PAY-09); worker reconcile/expire stubbed (PAY-04); action costs lost on restart (PAY-07) |
| **Phase 6: SQL Verification** | | | |
| Staging DB Integrity | `sum(ledger) == rpc_get_balance`, no negative balances, no orphan/mismatch rows | **PASS** (on 2 starter rows, 0 payments) | `docs/audits/payments/evidence/supabase-sql-verification.md` |
