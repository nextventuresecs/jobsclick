# Module 4 Payment System — Audit Executive Summary

**Audited Branch / Commit:** `origin/integration/staging` (`0d0c5d1`, 18 commits ahead of local `a555771`)  
**Verdict: NO-GO for production launch (and NO-GO for enabling `ENABLE_P2_PAYMENTS` on staging without fixes).**

While the core PostgreSQL settlement RPCs (`private_payments.settle_payment`, `charge_application`, `apply_refund`, `issue_invoice`), HMAC verification, and deny-all RLS backstop are well-engineered, **3 P0 blockers** (TOCTOU double-spend in `atomicDeduct`, client-supplied `cost` price tampering on `unlock-contact`/`feature-job`, and completely missing 12-month credit expiry) plus **7 P1 defects** (stubbed worker reconciliation/expiry, broken invoice download + HTML XSS, unpersisted admin action costs, synchronous webhook handling, missing wallet history/admin UIs) must be resolved before launch. Additionally, `ENABLE_P2_PAYMENTS` and `ENABLE_P2_WALLET_RECHARGE` are currently disabled on staging (`404 FEATURE_DISABLED`), preventing live Razorpay test-mode verification.

---

## Top 10 Risks
1. **PAY-01 (P0):** `CreditLedgerRepository.atomicDeduct` (`credit-ledger.repository.ts:204-241`) is non-atomic; 20 parallel `featureJob` calls on a 10-credit balance drive the balance to `-190`.
2. **PAY-02 (P0):** `unlockContactSchema` & `featureJobSchema` (`packages/validation/src/wallet.ts:14-22`) allow employers to pass `"cost": 1` to override 5/10-credit pricing.
3. **PAY-03 (P0):** 12-month credit expiry is not implemented in schema, `get_balance`, or `apps/worker` schedulers.
4. **PAY-04 (P1):** `reconcileProcessor` and `expireOrdersProcessor` use a no-op `listOrderPayments() => []` stub in production/staging worker runs, disabling reconciliation and risking false expiry of captured orders.
5. **PAY-05 (P1):** `RechargeModal` (`0d0c5d1`) now proxies via `/api/bff/wallet/invoice/.../html`, fixing the `401`, **but** still passes Razorpay `pay_xxx` which `findByIdOrOrderIdScoped` cannot resolve (`404`); `getInvoiceHtml` also has unescaped HTML XSS and omits IGST.
6. **PAY-07 (P1):** `WalletService.actionCosts` is an in-memory `Map` lost on restart and unaudited; `credit_action_costs` DB table only seeds `job_application`.
7. **PAY-06 (P1):** Dual starter-credit partial unique indexes (`'starter'` vs `'starter_credit'`) risk granting 20 free credits under concurrency.
8. **PAY-08 (P1):** `RazorpayWebhookController` contains `FakeGateway.seedPayment` test-helper code and passes raw `eventId` instead of `effectiveEventId` to `recordDispute`.
9. **PAY-09 (P1):** Razorpay webhooks execute DB/gateway calls synchronously in the HTTP handler instead of queuing to BullMQ/QStash with DLQ.
10. **PAY-10 / PAY-11 (P1/P2):** No UI for wallet transaction history, invoice list, or admin cost/tier configuration; raw uppercase error codes exposed in checkout modal; small mobile tap target on `EmployerHeader`.

---

## Architecture & Payment Sequence Diagram

```mermaid
sequenceDiagram
    autonumber
    actor User as User (Web / Mobile)
    participant Web as Next.js BFF (/api/wallet/*)
    participant API as NestJS API (Fastify)
    participant RZP as Razorpay Gateway
    participant DB as Supabase Postgres (private_payments)
    participant Worker as BullMQ Worker (apps/worker)

    User->>Web: Click Pay (packId / sponsorship)
    Web->>API: POST /wallet/recharge/create-order (or /institution/sponsorship/create-order)
    API->>RZP: orders.create(amountPaise, INR, receipt, notes)
    RZP-->>API: orderId (order_xxx)
    API->>DB: INSERT public.payments (status='created', snapshot)
    API-->>Web: { orderId, amount, currency, keyId }
    Web-->>User: Open Razorpay Checkout Modal
    User->>RZP: Complete UPI / Card / Netbanking
    RZP-->>Web: handler({ razorpay_order_id, razorpay_payment_id, razorpay_signature })
    Web->>API: POST /wallet/recharge/verify
    API->>API: verifyCheckoutSignature (HMAC-SHA256 timingSafeEqual)
    API->>RZP: payments.fetch(paymentId)
    API->>DB: SELECT public.rpc_settle_payment(...) [FOR UPDATE + ledger/grant + outbox]
    DB-->>API: { status: 'settled' }
    API-->>Web: { status: 'settled', balance }

    Note over RZP,API: Async Webhook Path (Currently Synchronous in API)
    RZP->>API: POST /webhooks/razorpay (x-razorpay-signature, x-razorpay-event-id)
    API->>API: verifyWebhookSignature (rawBody + RAZORPAY_WEBHOOK_SECRET)
    API->>DB: rpc_settle_payment / rpc_apply_refund / rpc_record_dispute

    Note over Worker,DB: Outbox & Background Jobs
    Worker->>DB: rpc_claim_outbox_batch (every 60s)
    Worker->>DB: rpc_issue_invoice (gapless JC/CN number + GST split)
    Worker->>Worker: renderInvoicePdf (@react-pdf/renderer) + Storage + Email
```

---

## Payment Endpoint Inventory

| Method & Path | Controller | Auth Guard | Roles | Rate Limit (`@Throttle`) | Feature Flag / Kill Switch |
|---|---|---|---|---|---|
| `GET /wallet/packs` | `WalletController` | `JwtAuthGuard`, `RolesGuard` | Any authenticated | Default global | `ENABLE_P2_WALLET_RECHARGE` |
| `GET /wallet/balance` | `WalletController` | `JwtAuthGuard`, `RolesGuard` | Any authenticated | Default global | None |
| `GET /wallet/transactions` | `WalletController` | `JwtAuthGuard`, `RolesGuard` | Any authenticated | Default global | None |
| `POST /wallet/recharge/create-order` | `WalletController` | `JwtAuthGuard`, `RolesGuard`, `WalletKillSwitchGuard` | `job_seeker`, `employer`, `admin` | 10 / 1h / user | `ENABLE_P2_PAYMENTS` + `WALLET_ENABLED` |
| `POST /wallet/recharge/verify` | `WalletController` | `JwtAuthGuard`, `RolesGuard` | Any authenticated (order owner) | 30 / 1h / user | `ENABLE_P2_PAYMENTS` |
| `GET /wallet/invoices` | `WalletController` | `JwtAuthGuard`, `RolesGuard` | Any authenticated | Default global | `ENABLE_P2_PAYMENTS` |
| `GET /wallet/invoice/:paymentId` | `WalletController` | `JwtAuthGuard`, `RolesGuard` | Owner or `admin` | Default global | `ENABLE_P2_PAYMENTS` |
| `GET /wallet/invoice/:paymentId/html` | `WalletController` | `JwtAuthGuard`, `RolesGuard` | Owner or `admin` | Default global | `ENABLE_P2_PAYMENTS` |
| `POST /wallet/grant` | `WalletController` | `JwtAuthGuard`, `RolesGuard` | `admin` | Default global | None |
| `POST /wallet/unlock-contact` | `WalletController` | `JwtAuthGuard`, `RolesGuard` | `employer`, `admin` | Default global | None |
| `POST /wallet/feature-job` | `WalletController` | `JwtAuthGuard`, `RolesGuard` | `employer`, `admin` | Default global | `ENABLE_P2_FEATURED_PROMOTIONS` |
| `GET /wallet/costs` | `WalletController` | `JwtAuthGuard`, `RolesGuard` | Any authenticated | Default global | None |
| `PUT /wallet/costs` | `WalletController` | `JwtAuthGuard`, `RolesGuard` | `admin` | Default global | None |
| `GET /institution/sponsorship/tiers` (+ aliases) | `InstitutionSponsorshipController` | `JwtAuthGuard`, `RolesGuard` | Any authenticated | Default global | None |
| `POST /institution/sponsorship/quote` | `InstitutionSponsorshipController` | `JwtAuthGuard`, `RolesGuard` | `intermediary`, `institution`, `admin` | 10 / 1h / user | None |
| `GET /institution/:id/sponsorship-quote` (+ aliases) | `InstitutionSponsorshipController` | `JwtAuthGuard`, `RolesGuard` | `intermediary`, `institution`, `admin` | 30 / 1h / user | None |
| `POST /institution/sponsorship/create-order` | `InstitutionSponsorshipController` | `JwtAuthGuard`, `RolesGuard`, `SponsorshipKillSwitchGuard` | `intermediary`, `institution`, `admin` | 10 / 1h / user | `ENABLE_P2_PAYMENTS` + `SPONSORSHIP_ENABLED` |
| `GET /institution/sponsorship` | `InstitutionSponsorshipController` | `JwtAuthGuard`, `RolesGuard` | `intermediary`, `institution`, `admin` | Default global | None |
| `POST /webhooks/razorpay` (+ aliases) | `RazorpayWebhookController` | `@Public()` + HMAC-SHA256 | Razorpay webhook | `@SkipThrottle()` | `ENABLE_P2_PAYMENTS` |
