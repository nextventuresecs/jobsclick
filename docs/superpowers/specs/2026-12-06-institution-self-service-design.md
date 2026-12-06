# Self-service institution registration

Requirements: AUTH-01–AUTH-05, AUTH-07, INT-01, INT-02, INT-04, BULK-01–BULK-05, JOB-03.

## User journey

Give Job Seeker, Employer, and Institution equally visible entries in Sign in and Create account on desktop and mobile in English and Hindi. Link the Institution Directory's Register Institution and Placement Officer Login actions directly to their respective institution flows. Existing institution users sign in and resume at their first incomplete step or open their workspace.

1. Register an institution account and verify its mobile number with an SMS OTP.
2. Verify the email address with an email OTP bound to the same account.
3. Complete the institution onboarding form, then finish the required institution profile fields.
4. Open the institution workspace automatically when both verified contacts and the completed profile are recorded. Profile setup remains available before workspace access opens. Each completed step persists across sign-out and return visits.

JobsClick staff approval and affiliation verification are removed from this registration flow. Institution affiliation is supplied by the registering user. Each registration is scoped to its own institution account. Membership and ownership of existing institutions come from server-side account records.

## Staff registration and access

The person who completes registration becomes the institution administrator and can open **Manage members**. To add a staff member, the administrator enters the staff member's name, work email and mobile number, then chooses the features the member can use. The workspace shows the member as pending until their first successful sign-in. Administrators can update permissions or revoke access from the same screen.

Staff use the regular **Sign in → Institution** entry. They enter their registered email, and JobsClick sends an OTP to the mobile number already associated with that staff registration. After verification, the server opens the institution workspace and applies that member's saved permissions. Staff register through the institution administrator and complete sign-in with their own contact details.

The following permission choices are proposed for launch. New staff registrations start with no permissions selected. **Manage members** is reserved for the institution administrator.

| Permission | What the member can do |
| --- | --- |
| View students | Open the roster and student records. |
| Register students | Add students individually. |
| Bulk upload | Download the template, import rosters, and review import results and error reports. Includes the student information needed for those import tasks. |
| Manage student invitations | Preview costs and schedule invitation waves. |
| View student activity | See invitation and activation status, profile readiness, and JobsClick application status. |
| Edit public profile | Update and preview the public page draft. |
| Publish public profile | Publish the public page. |

For example, a TPO can grant a staff member **Register students** and **Bulk upload**. That staff member can add students and import batches. The TPO retains control of invitation waves and their SMS costs unless they also grant **Manage student invitations**.

Workspace navigation shows the features assigned to that member. The server checks membership, institution and permission on every request, including direct URLs, downloads, bulk upload, and invitation scheduling. Updated permissions and revoked memberships apply to subsequent requests, including requests from an already signed-in session. Member creation, permission changes, and access revocation are audited.

## Workspace

- **Students** supports a searchable roster, individual student registration, bulk CSV and Excel upload, downloadable error reports, and invitation cost preview and scheduling. Every accepted row retains its source and enters Invited status. Bulk upload sends zero SMS.
- **Activity** initially shows invitation and activation status, profile readiness based on required profile fields, and JobsClick applications with employer, job and current status. This is the proposed first-release activity scope.
- **Public Profile** supports editing and previewing the institution page, then publishing it explicitly. Registration records and student information stay private. The public page may display self-reported affiliation.

## Approaches considered

- **Manual provisioning.** JobsClick staff check affiliation and provision institution accounts. This requires a staff handoff for each registration.
- **Self-service with staged access.** The user completes both OTP verifications, onboarding and profile before workspace access opens. The client selected this approach.
- **Immediate workspace access after OTP.** The user reaches student tools as soon as both contacts are verified, with profile editing in the workspace. This moves profile completion after first workspace access.

## Acceptance and release

- API authorization checks both contact verifications and profile completion for new institution administrators before enabling workspace access. Staff authentication binds the registered email, verified mobile and administrator-created membership. Workspace APIs enforce institution membership and feature permissions for both. Existing institution and student records cannot be claimed through self-registration. Concurrent requests and retries preserve a single registration and institution binding.
- A staff account added with only **Register students** and **Bulk upload** can sign in using its registered email and mobile OTP, register a student, and upload a batch. API calls to schedule invitations, access a different institution, or manage members are denied. Permission changes and revocation also apply to an already signed-in staff account.
- OTP verification uses the existing bot challenge and rate limits and verifies the saved contact details. Job seeker and employer accounts keep their existing sign-in and workspaces.
- A new staging account completes the flow in English and Hindi, signs out and resumes, adds a student, processes a mixed batch, reviews an error report, previews and schedules a test invite, and observes student activation. Tenant isolation and public contact privacy have regression coverage.
- The client decisions and corresponding issue scope need to reflect the launch inclusion of the selected public profile and student activity features. The repository requires human review of auth and OTP changes before release.
