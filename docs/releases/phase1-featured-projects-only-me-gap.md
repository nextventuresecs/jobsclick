# Release Note — Phase 1 Featured Projects (`only_me` Gap Between Migration and Deploy)

## Migration Window Behavior
When `supabase/migrations/20261230010000_seeker_featured_projects.sql` is applied **before** the matching API and Web release is deployed:

- The new `visibility` column on `public.seeker_portfolio_items` defaults to **`'only_me'`**.
- Existing rows are safely backfilled once (`WHERE pi.slug IS NULL`):
  - Profiles with `visibility = 'public'` **and** `public_sections.showcase = true` → item `visibility = 'public'`.
  - Profiles with `visibility = 'private'` **or** `public_sections.showcase = false`/missing → item `visibility = 'only_me'`.
- Any **brand-new project** created by the **old API** during the window between migration and API deploy omits `visibility` and therefore lands with **`visibility = 'only_me'`**.
  - **Impact:** It will appear in the owner's `/workspace` list, but will be **hidden from `/p/[handle]`** until the owner edits it in the new UI and sets visibility to `Public` or `Signed-in employers` (or an operator runs an explicit approved SQL update if desired).
  - **Why intentional:** Fail-closed privacy default prevents accidentally publishing draft or private work during rollout.
- Any brand-new project created by the old API omitting `slug` receives a unique default `project-<uuid>`, so inserts do not fail during the rollout window.

## Recommended Rollout Order
1. Apply `20261230010000_seeker_featured_projects.sql` (takes `lock_timeout = '5s'`).
2. Deploy `apps/api` (enforces `isOwnedProjectMediaPath`, `MAX_FEATURED_PROJECTS`, soft-delete/restore, `canViewSeekerProject`, and `Cache-Control: private, no-store`).
3. Deploy `apps/web` (Phase 1 UI & `/p/[handle]`, exposing the visibility selector directly beside `Publish`).

## Rollback Safety
`supabase/rollbacks/20261230010000_seeker_featured_projects.down.sql` acquires an `ACCESS EXCLUSIVE` lock and **aborts without changing anything** if any row has `deleted_at IS NOT NULL` or `visibility <> 'public'`.
