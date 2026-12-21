# Institution Self-Service Implementation Plan

**Goal** Deliver institution registration, staff access by feature, and a student workspace reachable from the main account entry points.

**Architecture** Keep signup and login decisions in the existing auth service. Store institution membership and feature grants on the server and use those grants to scope workspace operations before rendering navigation.

**Tech stack** Next.js, next-intl, NestJS Fastify, shared Zod schemas, and Supabase Postgres.

**Spec** `docs/superpowers/specs/2026-12-06-institution-self-service-design.md`

## Delivery slices

- [x] AUTH-01/02/07. Draft mobile and desktop account selection and open existing institution sign-in directly from the directory. Focused tests cover account choices and locales. The local Redis end-to-end suite covers existing-account access and the existing self-signup role checks. Human auth review remains open.
- [ ] AUTH-01–05, INT-01. Draft staged dual-OTP registration with durable onboarding and profile completion. Test resume after reauthentication, distinct contact binding, idempotent provisioning, and denial of workspace access until completion. Submit auth and database changes for human review.
- [ ] AUTH-05, BULK-01–05. Draft institution staff membership and administrator-managed feature grants. Cover registered email to mobile OTP sign-in, direct API access, revocation, separate SMS scheduling permissions, and tenant isolation.
- [ ] INT-02/04, JOB-03. Wire student management, real application activity, and public profile editing to the granted capabilities. Verify publication and contact privacy. Track these launch-scope P2 features on phase-labelled issues before enabling them.
- [ ] Run focused tests, all-package typecheck and lint, and a staging journey for a newly registered administrator and a restricted staff member.
