# Public pages and marketing audit

Source review of cached staging `f243207`. The in-app browser rendered the public `/hi` page, including Hindi navigation, search and an unavailable-jobs message. The shell runner did not resolve the same hostname. Raw first-response HTML, deployed SHA, link traversal, responsive layout and Lighthouse remain `UNVERIFIED`.

| ID | Priority | Area | File and line | Evidence and impact | Fix | Status |
| --- | --- | --- | --- | --- | --- | --- |
| INT-01 | P1 | Institution directory | `apps/web/src/app/institutions/page.tsx:79–92` | Calls `GET /profiles/institution`, which has no matching API list route at this revision. The failure silently shows `SAMPLE_INSTITUTIONS` as directory entries. | Wire an approved public list projection and keep the real-data and empty/error paths distinct using existing styling. | OPEN |
| AUTH-07 | P1 | Hindi directory navigation | `apps/web/src/app/institutions/page.tsx:191`, `:298`, `:390`, `:549` | Workspace entry, search and filters, profile links and how-it-works CTA dropped `/hi` on the reviewed source. | A local fix applies the existing rendering locale to directory navigation. Both English and Hindi regression cases pass. | FIXED locally |
| AUTH-07 | P1 | Hindi directory content | `apps/web/src/app/institutions/page.tsx:28` and directory JSX | Directory copy and metadata remain hardcoded in English. | Use the message catalog and send Hindi copy through client review. | OPEN |
| JOB-02 | P1 | Canonical metadata | Company and institution profile pages, institution directory | The routes previously inherited the home canonical. They now emit their own canonical and EN/HI alternates. | English and Hindi metadata regressions passed locally. | Fixed locally |
| EMP-04 / INT-01 | P1 | Public profile sharing | Company and institution profile pages | The routes now derive Open Graph metadata from existing public profile data. | Social embeds still need the provider fallback decision. | Partial |

Home fetches live `/jobs?limit=4` (`app/page.tsx:70`). Locale middleware and layout generate alternate links (`middleware.ts:110`, `app/layout.tsx:56`). Staging middleware has a `noindex, nofollow` path and the sitemap has a staging empty path. Privacy erasure has a dedicated authenticated web handler at `app/api/privacy/erasure/route.ts:7`. These are source observations. Client review of placeholder copy, native Hindi, TalkBack and low-end Android trials remains open.
