# Backlog

## Employer Verification
- **Status:** Not yet implemented (`business_profiles` currently has no `verification_status` or `is_verified` column, and no `verifications` table exists).
- **Current behavior:** Project visibility `employers_only` is labeled **"Signed-in employers"** (EN) / **"साइन-इन किए गए नियोक्ता"** (HI) and gates access to active users with role `employer` who have a `business_profiles` row.
- **Planned work:** Add employer verification status (e.g., Udyam / GSTIN review workflow, admin approval audit log, and DB-backed `verification_status`) before offering a verified-only visibility tier.
