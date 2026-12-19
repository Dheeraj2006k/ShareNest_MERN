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

On 2026-12-19, the final local regression command npm.cmd exec -w @sharenest/server -- vitest run passed: **5 files, 9 tests**. The tests use isolated MongoDB replica sets, not Atlas. npm.cmd run build passed, including client TypeScript compilation and Vite production output. npm.cmd run lint initially failed on an unused Express error-handler parameter; the no-op signature-preserving fix is in server/src/app.ts, and lint passed on rerun. npm.cmd audit --audit-level=low found **0 vulnerabilities**. The [Postman collection](../postman/ShareNest.postman_collection.json) parsed, its scripts compiled, all unsafe requests had Origin, and it passed the official v2.1 JSON Schema. It was not executed against Atlas.

Earlier reported results include Atlas connection and ping, required indexes, demo seed, health endpoints, browser login, and catalogue retrieval. Exact earlier logs are not retained in [PROGRESS.md](../PROGRESS.md), so they are reported prior evidence rather than newly executed checks.

## Remaining verification

Full browser journeys, mobile and keyboard accessibility checks, deployed application smoke tests, a Postman workflow demonstration, coverage measurement, and performance benchmarks have not been evidenced. Add results only after running those checks. Do not infer that a route is browser-verified merely because its HTTP integration test passed.

## Client session recovery check

The focused client test in [auth-session.test.ts](../client/tests/auth-session.test.ts) passed 7 tests covering protected 401 cache invalidation, a failed /auth/me recheck, one-request behavior with retries disabled, 403 authorization preservation, login and registration errors, successful auth cache restoration, and logout with valid or invalid sessions. The client production build typechecked main.tsx. In the existing Chrome session, the old bundle visibly retained Alex alongside repeated protected 401s; reloading the new bundle navigated to /login after /auth/me returned 401. A dummy invalid login showed its form error. The exact reason the original JWT was rejected remains unknown; successful login and registration were not repeated in the browser.

## Catalogue image and seed check

The M1 seed test verifies local image path validation, corrected categories, migration of a legacy seeded item, repeat-seed stability, and preservation of a manually created item and a custom external image. The M2–M3 HTTP test verifies an accepted local image path and rejects traversal. Both focused test files passed. Server and client workspace builds passed, as did focused server ESLint. After the development-database seed rerun, all 16 stable demo records had the expected category and image path; user/reservation/item counts stayed 5/12/17. All 16 local WebP paths returned HTTP 200 with image/webp in both Vite development and Express production-static serving. A local demo login and catalogue GET returned HTTP 200 and 16 local image paths among 17 items. Catalogue rendering has not yet been rechecked in a signed-in browser.
