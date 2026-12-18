# ShareNest
Neighborhood shared tool and appliance library. Borrow locally. Share responsibly.

The repository now contains the M1.1 backend database lifecycle foundation. Product APIs and the frontend are not implemented.

## Setup verified on Windows

Use Node.js **22.19.0** and npm **10.9.3** (pinned in `.nvmrc`, `package.json`, and `package-lock.json`). From this directory:

```powershell
npm.cmd ci
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run format:check
npm.cmd run build
npm.cmd run test:feasibility
npm.cmd run test:database
```

These commands passed on 2026-12-18. `npm.cmd ci` reported 0 audit vulnerabilities. `npm.cmd` avoids PowerShell execution policy issues with `npm.ps1`. The feasibility test downloads MongoDB 8.2.6 on first use and requires network access then.

## Workspace

- `packages/contracts`: strict TypeScript package with a shared Zod API error shape.
- `server`: Express 5 process with validated configuration, a managed Mongoose connection, required index checks, a transaction helper, and `/api/health/live` and `/api/health/ready`. There are no product routes, collection schemas, request validation middleware, or authentication yet.
- `client`: npm workspace placeholder only. Frontend work waits for D6 approval.

## Database feasibility verified

`npm.cmd run test:feasibility` starts an isolated MongoDB 8.2.6 WiredTiger replica set. Its two tests verify transaction commit and rollback, then race two transactions for one `(itemId, date)` slot under a real unique index. Exactly one insert commits; the other receives duplicate-key code 11000. The test checks the final database state and stops the replica set. It needs no Atlas credentials and does not use an external database URI.

`npm.cmd run test:database` starts another isolated replica set. Its three tests verify environment validation, required index creation and incompatibility detection, health responses, connection closure, and commit/rollback through the shared transaction helper.

## Backend configuration and start

Copy `.env.example` to `.env`, then set a real replica-set `MONGODB_URI` and a random `JWT_SECRET` of at least 32 UTF-8 bytes. Keep `.env` outside Git. Use `sharenest_dev`, `sharenest_test`, or `sharenest_prod` to match `NODE_ENV`. Production requires an HTTPS `APP_ORIGIN` and a TLS MongoDB URI. With a reachable replica set:

```powershell
npm.cmd run build
npm.cmd run indexes:ensure -w @sharenest/server
npm.cmd start
```

The explicit index command creates missing mandatory indexes and verifies their keys and options; it never drops existing indexes. Startup performs the same check before listening and fails on incompatible indexes. `live` reports process liveness; `ready` requires a connected, responding database. External database startup commands have not been run because no credentials or system MongoDB service are available here.

The root scripts build contracts before server. Git was initialized during M0.1; there is no commit. See [implementation plan](docs/IMPLEMENTATION_PLAN.md), [progress](PROGRESS.md), and [architecture](docs/ARCHITECTURE.md).

## Current limits

The M0 gate passed, and the M1.1 database lifecycle tests passed. Atlas connectivity, collection schemas, product API behavior, security middleware, frontend, and deployment remain unverified and are assigned to later features. The M0.2 connection-options typing issue was resolved by pinning TypeScript 5.9.3.

## Submission checklist
- Actual features, architecture and setup/run instructions
- Public GitHub repository and meaningful commits
- Postman collection and sample data/demo accounts (no real secrets)
- Screenshots of actual UI and optional demo video/deployed URL
- Test evidence, known limitations and 3–5 genuine Code0 activities
