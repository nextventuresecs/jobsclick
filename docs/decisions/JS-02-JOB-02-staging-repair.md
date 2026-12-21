# JS-02, JS-03, JS-05, JOB-02, JOB-03 and WAL-03 staging repair

## Candidate experience

- Profile readiness gives credit for preferred sectors in place of optional government identifiers. Leaving both identifiers blank must remain possible. Display job-matching consent only when recorded.
- Save a real UUID on first creation. Keep gender and birth date optional and visible only on the owner’s edit surface. Omit permanent street address because the seeker schema does not support it.
- Treat failed reads as unavailable. Only a missing profile or a confirmed empty tracker should invite first-time setup or display zero applications.
- Search by experience and rolling 1, 7 or 30 day posting windows before pagination. Keep the query on retries and language changes. The tracker uses application-linked job and employer names.
- Only offer recharge when both payment and wallet-recharge switches permit it and the authenticated packs request succeeds. The API remains responsible for authorization and settlement. No change to consent checkbox wording, credit pricing or settlement.

## Staging runbook

1. Check the web service API_URL and authenticated BFF target against the staging API. Compare public search results on the API and rendered website.
2. Run the location seed dry run against publisher files whose SHA-256 values match data/geo/README.md. Confirm the reference counts and check PIN 456001. After a roster change invalidate the location namespace. Empty lists must recover after seeding.
3. Smoke test with the two time-limited staging listings marked [TEST]. Their source is staging-js02-qa. Keep fixtures out of production.
4. Before release, run migration, catalog, PostgREST, tenant isolation, profile round-trip and payment checks. Review consent display and checkout visibility with a human. Confirm Razorpay test mode independently before a sandbox order. Never use real payment credentials for QA.
5. Verify profile save and reload, PDF output, a synthetic application, bilingual narrow-screen navigation and checkout in an approved test account. Recheck the staging reference cache after re-enabling it.

## JS-02 persistence

Seeker writes use Supabase as the sole store outside tests. The repository must never write a local profile in staging or production. Failed writes return a generic database error and leave the draft editable.
