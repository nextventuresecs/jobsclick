# JobsClick staging | Job seeker walkthrough

**Release recommendation — hold the seeker journey.** A candidate can draft a profile and reach the application tracker, but I could not find a job to apply for. The workspace also makes conflicting claims about consent and verification.

## Test record

Desktop Chrome, signed-in staging session provided by the user, plus an independent signed-out browser for job search. Used synthetic draft values only. Screens were inspected live. Personal screenshots and account identifiers are excluded from this report. Local source clues refer to a555771, 21 commits behind the locally tracked staging branch. The deployed revision and backend responses were not verified.

| Step | Result | User experience |
| --- | --- | --- |
| 1. Open /workspace while signed out | Friction | Redirected to /?authRequired=1. I had to open Sign In. The user handled authentication. Bring the sign-in prompt into focus and preserve the destination. |
| 2. Dashboard | High risk | Blank avatar, empty ID and stray comma beside Technical Candidate, 0% readiness. The original screenshot had populated fields. Returning from jobs still showed blank name and city. This does not prove data loss. Complete Profile Now opened step 1 on retest. |
| 3. Personal details | Partial | Empty Next focused Full Name with a browser alert. A blank profile defaulted to Male. Use an unselected option. Institutional Student changed the type but showed no linking guidance on step 1. Verify institution linking separately (JS-01). |
| 4. Location | High risk | Open State / UT. Only the placeholder and Not listed appeared. District was disabled. Select Not listed to reveal both manual fields. PIN 456001 returned a not-found message. Manually entering Madhya Pradesh and Ujjain allowed Next (JS-02). |
| 5. Education and identity | High risk | Matching consent was unchecked. I left it and both IDs blank and reached step 3. Summary showed active consent before and after the discarded draft. Label Aadhaar optional as clearly as APAAR. Keep identity separate from education (JS-05–07). |
| 6. Skills and preferences | Partial | Experience has no unit. Skills and languages are plain text with no examples. Only preferred locations explain separators. No obvious photo, category selector or dedicated trade certification control in these three steps despite the setup prompt. Relocation wording assumes factory work (JS-02). |
| 7. Back and Cancel | Pass | Back twice retained name, city, PIN and both manual fields. Cancel offered Keep editing and Discard changes. Discard restored the summary. A separate student-type edit also reverted to Individual. |
| 8. My Applications | Partial | Count and empty state agreed. Browse All Jobs provides a next step. No populated status history was available (JOB-03). |
| 9. CV and PDF | High risk | Unverified badge under Verified Vector Resume, missing candidate reference, stray punctuation and sections numbered 5, 3, 4. Download Official PDF produced two notifications with the same title. No completed file confirmed. Print was not invoked (JS-03). |
| 10. Language | Failed | Switching to Hindi changed the URL to /hi/workspace. English remained selected and the CV workspace stayed English. Find Jobs then mixed English navigation and Create Job Alert with Hindi body text. Hindi sector menu included untranslated categories. |
| 11. Job discovery | Blocked | Signed-in Chrome and independent public search both showed unavailable results. Retrying Hindi listings and English Electrician + Ujjain preserved the failure. English retry kept both filters. Could not open an employer listing or apply (JOB-02/03). |

## Fix order and acceptance checks

1. **Restore discovery and distinguish failures from empty data.** Trace the deployed jobs service and list response. Test with one known open role, zero matches and a forced service error. Only zero matches should advise widening filters. Verify the role opens, the user can return with filters intact and a test application appears exactly once in the tracker. Add the missing experience and posting-date filters from JOB-02 if still absent.
2. **Make profile and consent states trustworthy.** In apps/web/src/components/workspaces/seeker, seekerApi.ts lines 31–33 and 65–66 collapse failed and incomplete profile reads to null. Lines 82–84 and 100–101 turn failed application reads into empty arrays. Show loading, unavailable with Retry, and confirmed empty separately. Protect existing profiles from blank overwrites. SeekerProfileCard.tsx lines 109–114 display active consent unconditionally. Bind each purpose to its recorded state, including unknown. Verify against the same account in the editor and summary. Human review for consent wording. Use neutral headings such as My profile and My CV until verification is confirmed.
3. **Repair location selection.** Check the staging state roster, district mapping and PIN coverage separately. StateDistrictPicker.tsx lines 127–141 accepts an empty array as success. A missing states property also leaves no usable choices. This is a plausible explanation, not a confirmed staging cause. Cover empty, malformed, offline and successful loads. Compare the successful list with the 36-code reference in data/geo/README.md. Make manual entry and Retry explicit. Announce lookup results to assistive technology. Test by keyboard in both languages, including switching states and clearing stale districts.
4. **Make the CV usable.** Hide empty sections, suppress orphan punctuation and developer labels such as Hard Invariant #1. Explain which fields are needed before export. Verify one downloadable document for a complete profile, working links, Devanagari text and no exposed phone or email. Announce distinct preparing, ready and error states.
5. **Keep language and task consistent.** Test switching on every tab, reload, Find Jobs and return. Preserve the tab, draft and filters. Use a 360 px Android viewport and keyboard or screen reader to check focus, errors, overflow and actionable labels. Desktop inspection alone cannot establish accessibility compliance.

## Market comparison

- [Naukri onboarding](https://www.naukri.com/blog/onboarding-3-things-to-do-after-creating-naukri-profile/) connects role and location preferences to recommendations. Let candidates choose desired work and districts, then offer a filtered search even with a partial profile. Replace generic completion warnings with specific missing fields and links. Support freshers and non-factory roles.
- [SEEK visibility guidance](https://help.au.seek.com/article/Which-visibility-option-should-I-choose) separates discoverability from information shared on application. Show a preview of exactly what employers see and explain platform messaging. Keep JobsClick phone and email protection mandatory. Replace internal policy numbers and blanket privacy claims with concrete wording.
- Move the unexplained balance and Recharge off the primary dashboard pending confirmation of rollout scope. Give priority to Find jobs, Finish profile and Track applications. The recommended section repeated Browse All Jobs without showing individual roles.

## Limits

No saved profile mutation, identity entry, employer contact, payment, application or printing. No independent OTP delivery check, populated account comparison, verified PDF content, employer-side privacy check, mobile device test or assistive technology run. Competitor references are published guidance, not authenticated competitor tests.
