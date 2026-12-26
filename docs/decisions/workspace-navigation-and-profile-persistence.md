# Role workspaces

JS-02, EMP-01 and INT-01 share a navigation convention. Each workspace accepts
only its own tab names in the URL and falls back to its first tab. Seeker
subsections use the section parameter. Back and forward restore the selection.
Changing accounts resets component state. All three roles share a header with
account, language and notification controls. Primary destinations move to the
bottom of the screen on mobile. Employers and institutions open secondary
tasks from More. The existing invitations URL opens bulk onboarding.
Changing languages reloads the current route and preserves its query and hash.

Use empty fields for new profiles. Never substitute demonstration businesses
or institutions when loading fails. Only link to an institution's public page
after its slug is available.

Institution profile and CMS creation use UUIDs. The profile API round-trips
affiliation code, establishment year, principal name, trades, annual capacity,
placement brochure URL and description. The JSON store is for tests only.

## Local verification

Run `pnpm exec vitest run apps/web/test` from the repository root.
With the local Supabase project on port 54321, supply a short-lived local
service token in WORKSPACE_LOCAL_TEST_KEY for
`pnpm exec vitest run apps/api/test/role-profile-local.spec.ts`.
Without the token the three database tests skip. They create invited fixtures,
write twice through the API, check the database and API response, and clean up.
These tests use test identity headers and do not exercise browser authentication.

## Saved jobs, conversations and notifications

JOB-03, JS-05, NOT-03, INT-02 and INT-03 use the signed-in account for
workspace activity. The saved list comes from Supabase. Each account's old
browser bookmarks are imported once. A failed import leaves unfinished entries
for retry. A removed listing is discarded on a 404.

Employer conversations require an application to an owned job. Institution
conversations require current enrollment and retain the original institution
on each message. Transferring a student does not transfer the conversation.
Organizations send text. Seekers use predefined replies to avoid exposing
contact details. In-app notifications link to the relevant activity and read
state persists per recipient. These controls do not send SMS or push alerts.

An empty institution site starts without sample content. New inquiries start
as new. Owners can mark them contacted, admitted or closed. The previous
database constraint rejected every update away from new.

The institution editor reads its own structured content with GET
`/profiles/institution/cms`. The public endpoint replaces IDs with slugs and
cannot round-trip the editor document. The inquiries panel loads independently.
Quick Add stores a roll number on the enrolled profile. Older records have
no saved roll number. A blank brochure URL clears the previous value.

Review the workspace activity, inquiry lifecycle and roll number migrations before rollout.
Apply them before deploying the API. Run the local tests above with
`apps/api/test/workspace-local.spec.ts` to check bookmark isolation, messaging,
read state, inquiry statuses and enrollment changes against local Supabase.
