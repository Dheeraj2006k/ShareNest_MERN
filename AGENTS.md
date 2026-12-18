# ShareNest — agent instructions
Read this file, PROGRESS.md, docs/IMPLEMENTATION_PLAN.md and relevant specifications before editing. This is a MERN internship assessment, not a greenfield opportunity to redesign the product.

## Execution contract
- Implement only the explicitly authorized feature ID (or milestone if explicitly requested). Default to ONE feature per turn. Inspect git status, existing code and prior evidence first. Never overwrite unrelated user changes. Do not start the next feature automatically.
- Order: feasibility → database → backend → manual branding approval → frontend → deployment. No frontend implementation before D6 approval. A workspace placeholder is allowed.
- For each feature: identify acceptance criteria, implement a complete vertical slice within the authorized layer, run focused relevant checks, fix failures, update PROGRESS.md and relevant docs, report and stop. At milestone completion run its gate, then make a meaningful Git commit if authorized; do not commit secrets or unrelated changes. Never force push, reset destructively or push without permission.
- Reuse valid test evidence. Do not rerun full suites after tiny edits. Run focused tests for changed behavior and milestone gates; final regression at M8. Never weaken tests to pass. Report commands, results and untested areas truthfully.
- Stop at Code0 checkpoints after M1/M4/M5/M7D; user performs genuine Code0 analysis separately. Never fabricate findings or claim tool usage. Optional fifth after M8.
- Stop on missing credentials, incompatible dependencies, unresolved security/data integrity defects or contradictory specifications. Propose minimal corrections; do not silently change approved scope. Record approved decisions.

## Engineering standards
Use npm workspaces, TypeScript strict mode, React/Vite, Express 5, Mongoose, shared Zod contracts. Select compatible stable versions using official documentation and actual runtime checks; pin runtime and lockfile. Prefer Node 24 LTS if supported by environment; verify first. Windows-compatible commands; use npm.cmd if PowerShell blocks npm.ps1. No unnecessary dependencies, microservices, Redis, queues, generic repositories or DI frameworks.
Feature modules own persistence; controllers handle HTTP, services orchestrate, pure domain functions enforce rules, mappers expose DTOs. Avoid circular imports and arbitrary request-body spreading. Validate body/query/params; scope every resource query to trusted identity/community; enforce relationship permissions. Never expose password hashes, invite hashes, tokens or private pickup data. No secrets in repo/logs. Use transactions and conditional writes for critical invariants; pass session to every participating operation; no parallel operations inside transactions or external side effects in retryable callbacks.

## Evidence and completion
Report feature/milestone, status, changed files, decisions, exact test commands/results, security/integrity checks, blockers, docs, commit hash (if made), next feature and STOP. Distinguish planned from implemented. Update README incrementally with actual setup, features, architecture, tests and limitations. Do not claim production readiness or deployment without evidence.

## Specification map
PRODUCT = scope; ARCHITECTURE = boundaries; DATABASE = schemas/indexes; BUSINESS_RULES = invariants; API = contracts; SECURITY = controls; IMPLEMENTATION_PLAN = sequencing/gates; TESTING = verification; FRONTEND = deferred design; CODE0_EXPERIENCE = evidence; DEPLOYMENT = release; KNOWN_LIMITATIONS = honest gaps. If inconsistent, stop and ask rather than guessing.
