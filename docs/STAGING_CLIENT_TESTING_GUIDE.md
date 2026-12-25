# JobsClick — Staging Environment Client Testing & Verification Guide

**Target Environment:** `https://staging.jobsclick.live`  
**Purpose:** Step-by-step User Acceptance Testing (UAT) guide to verify every feature, expected behavior, and safety rule before promoting Staging to Production.

---

## 1. Before You Start: Staging Basics

Staging is an exact replica of the live JobsClick platform, but completely isolated from real users, real money, and search engines.

| Item | Staging Value | What This Means for You |
| :--- | :--- | :--- |
| **Website URL** | `https://staging.jobsclick.live` | Use this URL for all browser and mobile testing. |
| **API URL** | `https://api-staging.jobsclick.live` | Backend server (used automatically by the website). |
| **Payments** | **Test Mode Only** (`rzp_test_*`) | No real money is charged. Only Razorpay test cards/UPI work. |
| **Search Engines** | **Blocked from indexing** (`noindex`) | Google will not list the staging site in public search results. |
| **Database** | **Isolated Staging Database** | Test accounts, jobs, and uploads here will never touch production. |

### Recommended Test Accounts to Prepare
To test the full platform, keep **5 browser profiles or incognito windows** ready (one for each role):
1. **Job Seeker** (Self-signup via Phone OTP or Google/Email)
2. **Employer** (Self-signup via Phone OTP or Google/Email)
3. **Institution / College** (Assigned `intermediary` role by Admin)
4. **MSME Admin** (Assigned `msme_admin` role by Admin)
5. **Platform Admin** (Assigned `admin` role)

> **Tip:** Test on both a **desktop browser** and a **mobile phone (4G / Android Chrome)**, as the platform is designed mobile-first.

---

## 2. Public Website, Search & Bilingual (English / Hindi)

### 2.1 Home Page & Navigation (`/`)
- **How to test:** Open `https://staging.jobsclick.live` in a fresh browser.
- **Expected behavior:**
  - Page loads cleanly in under 2 seconds with clear calls-to-action for **Find Jobs**, **Companies**, **Institutions**, and **How It Works**.
  - Top navigation bar shows **Sign In / Register** when logged out, or **Workspace** + **Sign Out** when logged in.
  - On mobile screens, the navigation collapses into a clean hamburger menu.

### 2.2 English ↔ Hindi Language Switcher (`/hi`)
- **How to test:** Click the language switcher in the header to switch from **English** to **हिन्दी (Hindi)**, then navigate between `/hi`, `/hi/jobs`, `/hi/company`, and `/hi/workspace`.
- **Expected behavior:**
  - URL updates with `/hi/...` and all headings, buttons, navigation items, and form labels translate to Hindi.
  - No raw code keys (like `Navbar.findJobs`) or untranslated English error prose should appear.
  - Switching back to English returns you to the English version of the same page.

### 2.3 Public Job Board & Job Detail (`/jobs`, `/jobs/[slug]`)
- **How to test:**
  1. Go to `/jobs`. Search by keyword (e.g., `Electrician`, `Tally`, `Driver`), filter by job category (`Blue Collar`, `White Collar`, `Grey Collar`, `Open`), or filter by location/state/district.
  2. Click any job card to open `/jobs/[slug]`.
- **Expected behavior:**
  - Matching jobs appear quickly with pay range, location, category, and number of openings.
  - Public job detail page loads without requiring login.
  - Viewing the page source shows structured `JobPosting` JSON-LD metadata for search engines (and on staging specifically, the response header still carries `X-Robots-Tag: noindex, nofollow` so staging itself is not indexed).

### 2.4 Public Company & Institution Pages (`/company`, `/company/[slug]`, `/institutions`, `/institution/[id]`)
- **How to test:**
  1. Visit `/company` and click a company to open `/company/[slug]`.
  2. Visit `/institutions` and click an institution to open `/institution/[id]`.
- **Expected behavior:**
  - Public company pages load cleanly with company details, open jobs, and clean URL slugs.
  - Public institution pages display institution info and tabs (**Courses**, **Subjects**, **Fees**, **Departments**, **Faculty**, and **Inquiry**).
  - Submitting the **Inquiry** form on an institution page saves the inquiry and shows a confirmation toast.

### 2.5 Staging Search-Engine Protection Check (Optional Technical Check)
- **How to verify:** Open `https://staging.jobsclick.live/sitemap.xml` and `https://staging.jobsclick.live/robots.txt`.
- **Expected behavior:**
  - `sitemap.xml` is empty on staging.
  - `robots.txt` allows crawling (`Allow: /`) without a sitemap directive so bots can read the `X-Robots-Tag: noindex, nofollow` header.

---

## 3. Sign Up, Login & Account Security

### 3.1 Phone OTP Login & Self-Signup
- **How to test:**
  1. Click **Sign In / Register**.
  2. Choose role: **Job Seeker** or **Employer** (Notice: Admin/Institution roles are NOT available in self-signup).
  3. Enter a valid 10-digit Indian mobile number.
  4. Check the **Terms of Service & DPDP Privacy Notice** consent box.
  5. Complete the **Cloudflare Turnstile** verification widget and click **Send OTP**.
  6. Enter the 6-digit OTP received via SMS and submit.
- **Expected behavior:**
  - Cannot send OTP without accepting DPDP consent or passing Turnstile.
  - A **60-second cooldown** timer prevents spamming **Resend OTP**.
  - Requesting too many OTPs in a short window triggers a rate-limit message (per-number daily cap / per-IP hourly limit).
  - After entering the valid OTP, you are logged in and redirected to `/workspace`.

### 3.2 Email OTP & Secondary Email Verification (`/auth/verify-email`)
- **How to test:**
  1. In the login modal, switch to the **Email** channel, enter an email, accept consent, and verify the OTP.
  2. Or, inside your logged-in workspace, add a secondary email address and click the verification link sent to your inbox.
- **Expected behavior:**
  - Verification email arrives via Resend.
  - Clicking the link opens `/auth/verify-email` and confirms your email is verified.

### 3.3 Google Sign-In (If Enabled) & Phone Linking
- **How to test:**
  1. If `NEXT_PUBLIC_ENABLE_GOOGLE_LOGIN=true` on staging, click **Continue with Google** in the login modal.
  2. Complete Google login and return via `/auth/callback`.
  3. If prompted to link a phone number, complete the **Link Phone** modal with OTP.
- **Expected behavior:**
  - Google redirects cleanly back to `https://staging.jobsclick.live/auth/callback` and signs you into `/workspace`.
  - Phone linking verifies the 10-digit mobile number via OTP and attaches it to your account.

### 3.4 Session Persistence & Sign Out All Devices
- **How to test:**
  1. Refresh the page after logging in — confirm you stay logged in.
  2. Log in on two browsers/devices, then click **Sign Out All Devices** (if exposed in account security) or **Sign Out**.
- **Expected behavior:**
  - **Sign Out** logs out the current browser.
  - **Sign Out All Devices** invalidates all active sessions across devices immediately.

---

## 4. Job Seeker Workspace (`/workspace`)

Log in as a **Job Seeker** and open `/workspace`. You should see 4 tabs: **Overview**, **Applications**, **Profile**, and **CV Preview**.

### 4.1 Profile, Demographics & Skills (`Profile` Tab)
- **How to test:**
  1. Fill in Full Name, Date of Birth, Gender, City/State/District, Education/Qualification, Experience, Languages, and Job Categories.
  2. Select **Seeker Type**: `Individual` or `Student` (if Student, link to an Institution).
  3. Add **Short-Term / Gig Skill Tags** (e.g., `Tally`, `Hindi Typing`, `Driving`).
  4. Save the profile and refresh the page.
- **Expected behavior:**
  - All fields—including DOB, gender, skills, and institution link—save and remain intact after page refresh.

### 4.2 Aadhaar (Last 4 Digits Only) & APAAR ID (`Profile` Tab)
- **How to test:**
  1. Locate the optional **Aadhaar** and **APAAR ID** fields.
  2. Observe the DPDP consent notice before entering anything.
  3. Enter only the **last 4 digits** of Aadhaar (or test entering more than 4 digits to verify validation blocks full Aadhaar numbers) and an optional APAAR ID, then save.
- **Expected behavior:**
  - **Hard Invariant:** The system NEVER accepts or stores a 12-digit full Aadhaar number—only the last 4 digits + verification flag.
  - Consent text is clearly shown before collection.

### 4.3 Digital CV Preview & PDF Resume Download (`CV Preview` Tab)
- **How to test:**
  1. Switch to **CV Preview**.
  2. Verify your name, qualification, location, skills, verification badge, and **Privacy Notice** (phone/email hidden).
  3. Click **Download PDF** (`/api/profiles/seeker/me/pdf`) and also test **Print Resume**.
  4. If your profile contains Hindi/Devanagari text, check the generated PDF.
- **Expected behavior:**
  - A clean PDF downloads without opening a blank/broken tab.
  - Hindi/Devanagari characters render properly (no blank boxes `□□□`).
  - Your phone number and email are **NOT** printed on the shareable CV.

### 4.4 Applying for Jobs & Tracking Applications (`Applications` Tab)
- **How to test:**
  1. Go to `/jobs`, open a job, and click **Apply Now** (`JobApplyButton`).
  2. Return to `/workspace` → **Applications** tab.
  3. On `/jobs`, also test **Save Search Alert** (if visible).
- **Expected behavior:**
  - One-click apply succeeds immediately and prevents duplicate applications to the same job.
  - The applied job appears in your **Applications** list with status `Applied` (and updates when the employer changes it to `Shortlisted` or `Rejected`).
  - *Note on Save Search Alert:* Currently a Phase 2 preview saved locally in your browser (`localStorage`), not sent as background emails/SMS yet.

---

## 5. Employer Workspace (`/workspace` & `/company/bulk-onboard`)

Log in as an **Employer** and open `/workspace`. You should see 6 tabs: **Overview**, **Company Profile**, **Manage Jobs**, **Post Job**, **Applicants**, and **QR Code**.

### 5.1 Company Profile & Public Page (`Company Profile` & `QR Code` Tabs)
- **How to test:**
  1. Fill in Company Name, Ownership Type, Enterprise Size, Sector, Address, About, Contact details, and upload a Logo. Save.
  2. Open the **QR Code** tab, download the Walk-in QR Poster, and scan or visit the public company link (`/company/[slug]`).
- **Expected behavior:**
  - Company profile saves and updates the public `/company/[slug]` page.
  - Downloadable QR code resolves directly to your public company page.

### 5.2 Posting & Managing Jobs (`Post Job` & `Manage Jobs` Tabs)
- **How to test:**
  1. Go to **Post Job**, enter Title, Description, Category (`Blue`, `White`, `Grey`, `Open`), Pay Range, State/District, Openings, Skills, and Expiry Date. Submit.
  2. Check **Manage Jobs** and search for the job on public `/jobs`.
- **Expected behavior:**
  - Job appears immediately in **Manage Jobs** and is searchable on `/jobs`.
  - You can edit, close, or review applicants for your own jobs (and cannot edit another company's jobs).

### 5.3 Reviewing Applicants & Candidate Privacy Check (`Applicants` Tab)
- **How to test:**
  1. Open **Applicants** for a job that has received applications from your Job Seeker test account.
  2. Click an applicant to open the detail modal.
  3. **CRITICAL CHECK:** Look for the Job Seeker's phone number or email address.
  4. Change the applicant's status to **Shortlisted** or **Rejected**, then check the Job Seeker's workspace.
- **Expected behavior:**
  - **Hard Invariant #1 (Privacy):** The Employer **NEVER** sees the Job Seeker's phone number or email address anywhere in the list, modal, or network response.
  - Status updates (`Shortlisted` / `Rejected`) save and immediately reflect in the Job Seeker's **Applications** tab.

### 5.4 Employer Bulk Onboarding (`/company/bulk-onboard`)
- **How to test:**
  1. Navigate to `/company/bulk-onboard`.
  2. Download the sample CSV template, add 2–3 test rows with valid 10-digit phone numbers (or test 1 invalid phone number to verify error reporting), and upload.
- **Expected behavior:**
  - Upload is accepted and processed in the background.
  - **Hard Invariant #2:** Imported users are created in `invited` state, and **ZERO SMS messages are sent automatically during import**.
  - Invalid rows are flagged with clear reasons (e.g., invalid phone format or duplicate).
  - **Hard Invariant #3:** Every imported row retains its `source` tag.

---

## 6. Institution / College Workspace (`/workspace`)

Log in as an **Institution (`intermediary`)** and open `/workspace`.

### 6.1 Institution Profile & Campus QR (`Profile` & `QR Code` Tabs)
- **How to test:**
  1. Complete Institution Name, Type, Affiliation, Address, Contact, and Logo.
  2. Check **QR Code** tab to generate/download the Campus QR Poster.
  3. Open `/institution/[id]` to verify the public page reflects your updates.
- **Expected behavior:**
  - Profile saves and public institution page updates cleanly.

### 6.2 Student Directory, Quick Add & Bulk Import (`Students` & `Bulk Import` Tabs)
- **How to test:**
  1. Use **Quick Add Student** to add 1 student manually.
  2. Use **Bulk Import** to upload a student CSV file.
  3. Refresh the **Students** tab.
- **Expected behavior:**
  - Students appear in the directory linked to your institution.
  - Bulk-imported students start in `invited` state with **0 SMS sent at import**, and keep the institution's `source` attribution.

### 6.3 Invite Wave Scheduler (`Invitations` Tab)
- **How to test:**
  1. Open **Invitations** (`InviteWaveScheduler`).
  2. Preview an invite batch for `invited` students and check the **cost preview** before sending.
- **Expected behavior:**
  - Shows count of `invited` students and estimated SMS cost before any send is triggered.
  - Only sends invites to students belonging to your institution's batch.

### 6.4 Placement Dashboard, CMS & Sponsorship (`Placements`, `CMS`, `Inquiries`)
- **Note for Staging:** These are **Phase 2** features.
  - **Sponsorship:** Gated by `SPONSORSHIP_ENABLED` (default `false` in staging). If disabled, sponsorship purchase is blocked. If enabled in staging, it uses Razorpay **Test Mode** only.
  - **CMS / Inquiries / Placements:** Verify tabs load without crashing; note that full Phase 2 workflows are out of MVP scope unless explicitly enabled for testing.

---

## 7. Platform Admin & MSME Admin Workspace (`/workspace`)

Log in as **Admin (`admin`)** or **MSME Admin (`msme_admin`)**.

### 7.1 Overview, Job Moderation & Abuse Reports (`Overview` & `Jobs` Tabs)
- **How to test:**
  1. As a Job Seeker or public user, report a job using **Report Job** (`ReportJobModal`) on `/jobs/[slug]`.
  2. As Admin, open **Jobs** tab in `/workspace`.
  3. **Approve**, **Hide**, or **Remove** a job.
- **Expected behavior:**
  - Reported jobs are visible to Admin.
  - Hidden/Removed jobs disappear from public `/jobs` search immediately.

### 7.2 Business Directory & User Management (`Businesses` Tab)
- **How to test:**
  1. View listed businesses/employers and institutions.
  2. Toggle enable/disable on a test account and verify that disabled accounts cannot perform protected actions.
- **Expected behavior:**
  - Admin can inspect and moderate businesses/users.
  - Non-admin users cannot access `/admin` endpoints (must receive `403 Forbidden`).

### 7.3 Immutable Audit Log (`Audit` Tab)
- **How to test:**
  1. Perform an admin login, a bulk import, and a data export.
  2. Open the **Audit** tab.
- **Expected behavior:**
  - **Hard Invariant #6:** Every admin login, bulk import, and data export is recorded with actor, action, and timestamp.
  - Audit entries cannot be edited or deleted by anyone (including Admins).

### 7.4 District Reports, SMS Spend & MSME Broadcast (`Reports` & `Broadcast` Tabs)
- **How to test:**
  1. Open **Reports** (`DistrictReports`) to view sign-ups, jobs, applications, imports, and daily SMS spend.
  2. Check **MSME Broadcast** (`MsmeBroadcastConsole`) if testing `msme_admin` (Phase 2 preview).
- **Expected behavior:**
  - Reports load without error; daily SMS spend tracks against configured budget thresholds.

---

## 8. Wallet & Payments (Phase 2 Feature Gate)

In staging, `WALLET_ENABLED` and `SPONSORSHIP_ENABLED` default to **`false`** (disabled) until explicitly turned on for payment testing.

- **If disabled (Default Staging):**
  - Core MVP flows (Job Seeker applying to jobs, Employer posting jobs & reviewing applicants) work **without** requiring wallet credits.
- **If enabled for Razorpay Test Mode testing:**
  - Opening the Recharge modal (`RechargeModal`) opens Razorpay Checkout in **Test Mode** (`rzp_test_*`).
  - Completing a test payment verifies the signature via `/api/wallet/verify` and updates the balance in `/api/wallet/balance`.
  - **Hard Invariant #7:** Credit balances are always calculated from the append-only ledger, never edited directly.

---

## 9. Privacy & DPDP Right to Erasure (`/privacy`)

- **How to test:**
  1. Navigate to `https://staging.jobsclick.live/privacy`.
  2. Review the DPDP disclosures (Candidate Privacy Protection, Aadhaar Last-4 Only).
  3. While logged in as a **disposable test user**, scroll to the **Account Deletion / Data Erasure** section (`ErasureRequestSection`) and submit an erasure request.
- **Expected behavior:**
  - The request triggers `/api/privacy/erasure`, anonymizes/erases the user's personal data per DPDP rules, and logs the user out.
  - Attempting to log back in or fetch that user's profile confirms PII is gone.

---

## 10. Pre-Production Go / No-Go Sign-Off Checklist

Before approving promotion from **Staging** to **Production**, verify every row below:

| Area | Check | Pass / Fail | Notes |
| :--- | :--- | :--- | :--- |
| **Public & SEO** | Home, `/jobs`, `/company/[slug]`, `/institution/[id]` load < 2s; staging has `noindex` header | [ ] | |
| **Bilingual** | English & Hindi (`/hi`) switch cleanly across all pages with no raw keys | [ ] | |
| **Auth & OTP** | Phone OTP + Turnstile + DPDP consent + 60s cooldown + rate limit work | [ ] | |
| **Seeker** | Profile + skills + Aadhaar last-4 only + Job Apply + PDF Resume Download (with Hindi) | [ ] | |
| **Employer** | Company profile + QR Poster + Post Job + Shortlist/Reject + **Phone/Email hidden** | [ ] | |
| **Bulk Import** | CSV upload creates `invited` users with **0 SMS at import** and preserves `source` | [ ] | |
| **Institution** | Profile + Student directory + Bulk import + Invite wave cost preview | [ ] | |
| **Admin & Audit** | Job moderation + Business moderation + Immutable Audit Log records actions | [ ] | |
| **Privacy / DPDP** | `/privacy` erasure flow works end-to-end on a disposable test account | [ ] | |
| **Test Mode Guard** | Confirmed Razorpay is `rzp_test_*` and no real SMS/charges leaked | [ ] | |

**Tested By:** ___________________________  
**Date:** ___________________________  
**Decision:** `[ ] Approved for Production`  /  `[ ] Hold — Issues Found`
