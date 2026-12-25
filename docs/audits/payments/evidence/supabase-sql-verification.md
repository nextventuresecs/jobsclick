# Supabase Staging Read-Only SQL Verification (Project: afxgvtfaofpnlhdsexnp, jobsclick-staging)
Timestamp: 2026-12-07T22:17+05:30

## 1. Table Row Counts
- public.payments: 0
- public.credit_ledgers: 2
- public.invoices: 0
- public.institution_sponsorships: 0
- public.payment_refunds: 0
- public.credit_action_costs: 1 (action='job_application', cost=1)
- private_payments.payment_anomalies: 0
- private_payments.webhook_events: 0
- private_payments.outbox: 0

## 2. Ledger Sum vs private_payments.get_balance(user_id)
- user_id 277ad06a-1283-40eb-8bf7-aa1ee0a97739: ledger_sum=10, rpc_balance=10, entry_count=1
- user_id a2b0466c-af9b-496d-b8f0-7aacf1754e40: ledger_sum=10, rpc_balance=10, entry_count=1
- Negative balances: 0 rows

## 3. Captured Payments Missing Credit/Sponsorship Grant
- Query returned 0 rows (0 captured payments exist on staging).

## 4. Payments Status Breakdown
- Query returned 0 rows (0 payment rows exist on staging).

## 5. Invoice Totals vs Payment Amounts
- Query returned 0 rows (0 invoice rows exist on staging).

## 6. RLS & Policy Status
- public.audit_logs, credit_action_costs, credit_ledgers, institution_sponsorships, invoices, payment_refunds, payments, platform_settings: rowsecurity=true, 0 policies (deny-all backstop for anon/authenticated).
- private_payments.*: internal schema, EXECUTE on all private_payments functions restricted to postgres and service_role, search_path="".
- public.unlock_contact_with_ledger: SECURITY DEFINER, search_path='public, pg_temp', EXECUTE granted to jobsclick_api, postgres, service_role.

## 7. Platform Settings (invoice_settings)
- legal_name: "Indian Job Portal Private Limited"
- gstin: "27AAPFU0939F1ZV"
- state_code: "27"
- sac: "998311"
- series_prefix: "JC"
