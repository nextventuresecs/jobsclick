# Staging OTP verification

On 2026-12-06, the staging tester confirmed SMS delivery and reported HTTP 400 on verification. The phone modal sent a browser-generated `consentTimestamp`. The strict API schema rejected the extra key before OTP verification ran.

The draft fix uses the same payload builder for phone, email, and phone-link verification, with a contract test against each endpoint's strict schema. It also maps verification failures to English and Hindi messages and limits validation diagnostics to counts.

After a human deploys the reviewed fix to staging, verify sign-in with the authorized staging number. Record SMS delivery, verification status, cookie attributes, the authenticated profile response, and revocation. Record account and ledger evidence using read-only staging queries. Check rate limits and negative OTP behavior using isolated fixtures. Leave staging test-account distribution pending until the live sign-in and session checks pass.
