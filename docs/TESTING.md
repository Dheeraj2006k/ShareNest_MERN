# Testing and verification

## Implemented tests

Vitest runs against an isolated MongoDB memory replica set. The HTTP integration tests use native fetch against the local Express app. The database is initialized with real indexes; the tests do not use Atlas credentials or a production database.

| File | Verified scope |
| --- | --- |
| [replica-set.test.ts](../server/tests/replica-set.test.ts) | Transaction commit/rollback and concurrent inserts under the unique item/date slot index |
| [database-lifecycle.test.ts](../server/tests/database-lifecycle.test.ts) | Environment validation, index initialization/refusal, health behavior, transaction helper, connection close |
| [m1-integrity.test.ts](../server/tests/m1-integrity.test.ts) | Calendar dates, seven-model seed integrity, repeat seed, uniqueness, possession compare-and-set |
| [m2-m3-http.test.ts](../server/tests/m2-m3-http.test.ts) | Authentication, community isolation, listing operations, private field handling |
| [m4-m6-http.test.ts](../server/tests/m4-m6-http.test.ts) | Concurrent approval, possession, early return, dashboard, notification privacy |

The root scripts for the first three groups are test:feasibility, test:database, and test:m1. The M2–M3 and M4–M6 files have no dedicated package scripts; do not describe them as such. Typecheck, lint, format:check, and build are root scripts.

## Recorded results

The feasibility, database lifecycle, M1 integrity, M2–M3 HTTP, and M4–M6 HTTP tests were reported passing. TypeScript compilation and production builds passed. npm audit reported zero vulnerabilities. Atlas connection and ping, required indexes, demo seed, health endpoints, browser login, and catalogue retrieval were also verified locally. Exact later test logs are not retained in [PROGRESS.md](../PROGRESS.md), so these are reported results, not a newly executed gate.

## Remaining verification

Full browser journeys, mobile and keyboard accessibility checks, deployed application smoke tests, final regression, coverage measurement, and performance benchmarks have not been evidenced. Add results only after running those checks. Do not infer that a route is browser-verified merely because its HTTP integration test passed.
