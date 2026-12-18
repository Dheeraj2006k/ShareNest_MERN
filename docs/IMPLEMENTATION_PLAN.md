# Execution plan
One feature ID per authorization by default. Each row is a sequential feature with acceptance criteria; stop after it. At last feature of milestone run gate and commit with permission. No frontend before D6. P1 may be skipped with explicit record.

| ID | Feature / acceptance |
|---|---|
| M0.1 | Inspect runtime/git; initialize npm workspaces, TS/lint/format, server/contracts skeleton and client placeholder; reproducible install and typecheck. |
| M0.2 | Replica-set feasibility spike: actual commit/rollback and concurrent unique slot insert; record environment and fallback if binary download fails. |
| M1.1 | Env/database lifecycle, health, transaction helper and index verification; fail fast on missing config/index. |
| M1.2 | Users/communities/items schemas and indexes; strict validation, secrets excluded. |
| M1.3 | Reservation/slot models, date utilities, state machine; unique index and calendar rules. |
| M1.4 | Activity/notification models; append-only activity API boundary. |
| M1.5 | Idempotent seed and integrity tests; all seven models, rollback, uniqueness, possession CAS, isolated tests. Gate M1; Code0 stop. |
| M2.1 | Register/login/logout/me, JWT cookie, password hashing, Origin/rate limits; auth tests. |
| M2.2 | Invite onboarding and active membership middleware; concurrent join cannot switch community; isolation tests. |
| M2.3 | Profile read/edit; whitelist fields, safe DTO. Gate M2. |
| M3.1 | Create/edit/get item, ownership and private fields; tests. |
| M3.2 | Catalogue/mine search/filter/sort/pagination, scoped reads; tests. |
| M3.3 | Pause/resume/archive and coordinated writes; archive orchestration interface; tests. Gate M3. |
| M4.1 | Availability endpoint and request creation, date/eligibility checks, activity. |
| M4.2 | Approval transaction and unique slots, concurrent approval/archival tests. |
| M4.3 | Reject/cancel, history/detail, scoped expiry for pending/approved, slot release; race/rollback tests. Gate M4; Code0 stop. |
| M5.1 | Handover snapshot and physical CAS, concurrent handover and overdue blocking tests. |
| M5.2 | Initiate/confirm return, condition and early slot release; rollback tests. |
| M5.3 | Participant timeline, derived overdue, complete lifecycle verification. Gate M5; Code0 stop. |
| M6.1 | Dashboard bounded aggregation, privacy and actionable data. |
| M6.2 | Optional notifications (only authorized); recipient/read semantics. |
| M6.3 | Backend security regression, Postman collection, README evidence. Gate M6. |
| D6 | STOP: user approves logo, palette, typography, navigation/layout and responsive design; update FRONTEND.md. |
| M7A.1 | Approved frontend foundation, router, providers, API client, layouts. |
| M7A.2 | Auth/onboarding/profile and protected routing; integration checks. |
| M7B.1 | Catalogue, search/filter/pagination, item detail/calendar. |
| M7B.2 | Listing create/edit/mine/pause/resume/archive; integration checks. |
| M7C.1 | Request form, borrowing/lending lists and reservation detail. |
| M7C.2 | Approval/reject/cancel/handover/return forms, timeline, conflict handling. |
| M7D.1 | Dashboard, optional notification UI, responsive/accessibility polish. |
| M7D.2 | Frontend integration gate; Code0 stop. |
| M8.1 | End-to-end critical workflows and final regression; optional Code0 review. |
| M9.1 | Single-origin production build/deploy configuration, smoke tests with actual credentials when supplied. |
| M9.2 | Final README, screenshots, sample data, Code0 evidence, limitations, submission checklist. |

Milestone gates: M0 reproducible setup and actual DB feasibility; M1 integrity; M2 auth/isolation; M3 ownership/catalogue; M4 slots/concurrency/cancel; M5 possession/returns/expiry; M6 backend regression/security; M7A–D relevant UI integration; M8 final regression; M9 actual deployment smoke or explicitly blocked. Commit examples feat(db): add core schemas; feat(reservations): enforce atomic approval. Never claim gate passed without evidence.
