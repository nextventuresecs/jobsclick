# Module 4 Payment System — Dependency-Ordered Remediation Plan

## Phase A — Immediate P0 Security & Money-Loss Blockers (Before Enabling `ENABLE_P2_PAYMENTS`)
1. **PAY-02 (Effort: S):** Remove client-supplied `cost` from `unlockContactSchema` and `featureJobSchema` (`packages/validation/src/wallet.ts`), and resolve action costs strictly server-side from `public.credit_action_costs`. Add `IF p_cost <= 0` guard inside `public.unlock_contact_with_ledger`.
2. **PAY-01 (Effort: M):** Replace `CreditLedgerRepository.atomicDeduct` with an atomic `SECURITY DEFINER` Postgres RPC (`private_payments.charge_employer_action`) using `pg_advisory_xact_lock` so `featureJob` and `deductForFeaturedPromotion` cannot double-spend under concurrency.
3. **PAY-06 (Effort: S):** Unify starter credit `reason` to `'starter_credit'` across triggers, repos, and unique indexes so concurrent signup + apply cannot grant 20 credits.
4. **PAY-12 (Effort: S):** Pin `SET search_path = ''` on `public.unlock_contact_with_ledger` and run `VALIDATE CONSTRAINT` on `payments` and `institution_sponsorships` check constraints.

## Phase B — P1 Core Reliability, GST Compliance & Worker Wiring
5. **PAY-04 (Effort: M):** Wire real `RazorpayNodeGateway` into `apps/worker/src/payments/reconcile.processor.ts` and `expire-orders.processor.ts` (replacing the `listOrderPayments() => []` stubs), and pass Razorpay daily settlement totals to `checkDailyReconciliation()`.
6. **PAY-05 (Effort: M):** Support `gateway_payment_id` (`pay_xxx`) lookup in `PaymentRepository.findByIdOrOrderIdScoped` (or return internal `paymentId` from `/wallet/recharge/verify`), and escape HTML / render `@react-pdf/renderer` PDF with proper CGST+SGST vs IGST display.
7. **PAY-07 (Effort: M):** Seed `UNLOCK_CANDIDATE_CONTACT` and `FEATURE_JOB` in `public.credit_action_costs`, back `WalletService.getActionCost`/`setActionCost` with the DB table, and write `audit_logs` on admin cost updates.
8. **PAY-08 & PAY-09 (Effort: S + M):** Remove `FakeGateway.seedPayment` auto-seeding from production `RazorpayWebhookController` & `PaymentService`, pass `effectiveEventId` to `recordDispute`, and decouple Razorpay webhook processing onto BullMQ/QStash with DLQ alerting.
9. **PAY-03 (Effort: L):** Implement 12-month credit expiry (`expires_at` / batch tracking + scheduled expiry worker job) and update `private_payments.get_balance` / ledger queries accordingly.

## Phase C — P1/P2 Frontend UX, History UI & Staging Re-Verification
10. **PAY-10 (Effort: L):** Add Wallet Transactions & Invoices tab (for seekers/employers/institutions) and Admin Credit Costs / Sponsorship Tiers configuration UI.
11. **PAY-11 (Effort: M):** Map all API error codes (`WALLET_DISABLED`, `ORDER_CREATION_FAILED`, etc.) to localized EN/HI user-friendly messages, enforce `>= 44px` tap targets on payment buttons, and show `₹/credit` + IGST/CGST+SGST preview before checkout.
12. **PAY-13 (Effort: S):** Enable `ENABLE_P2_PAYMENTS`, `ENABLE_P2_WALLET_RECHARGE`, `WALLET_ENABLED`, `SPONSORSHIP_ENABLED` on Railway staging (with `rzp_test_*` keys only) and re-run live Razorpay test-mode checkout, webhook, refund, invoice, and mobile/desktop UI verification.
