# ShareNest

![ShareNest logo](client/public/logo.svg)

**A neighborhood library for tools and household items.** ShareNest lets members of one community list useful items, request a borrowing period, record handover and return, and see the history of each loan. This repository contains the MERN application implemented through M7 for the Frigga Cloud internship assessment. See [project progress](PROGRESS.md) for the evidence and remaining submission work.

## The problem and solution

Useful equipment often sits idle while neighbors need it briefly. Informal lending makes availability, responsibility, and item condition hard to track. ShareNest gives a community a private catalogue and a documented lending process: the owner approves a request, both sides can follow its status, and handover and return record who has physical possession.

## Implemented features

- Email/password registration and login, profile editing, invite-code community onboarding, and community-scoped access.
- Catalogue search and filters, listing creation/editing, owner controls to pause, resume, and archive, and date-based availability.
- Sixteen optimized local WebP demo images with category-specific fallback icons for listings without images.
- Borrowing requests, owner approval/rejection, cancellation, handover, return initiation/confirmation, activity history, and condition snapshots.
- Borrowing/lending dashboards and recipient-scoped notifications with read state.
- Responsive React interface for the above flows and an Express API with liveness/readiness endpoints.
- Transactional approval, unique reservation slots, demo seeding, and startup index validation.

The screens and API are implemented. Browser checks cover login and catalogue retrieval; the screenshots below show additional rendered pages, but do not establish that every interaction was exercised.

## Application screenshots

Screenshots from the local application with synthetic demo data:

| Overview and discovery | Listings and item details |
| --- | --- |
| ![ShareNest landing page](docs/screenshots/landing.png)<br>**Landing:** introduction and sign-in entry point. | ![Signed-in dashboard for the demo community](docs/screenshots/dashboard.png)<br>**Dashboard:** community summary and activity counts. |
| ![Catalogue with product images and filters](docs/screenshots/explore.png)<br>**Catalogue:** search and filter controls with item cards. | ![Demo user's listings](docs/screenshots/my-listings.png)<br>**My listings:** items shared by the signed-in demo user. |
| ![Item details and availability selection for a ladder](docs/screenshots/reservation.png)<br>**Item details:** condition, availability, and reservation form. | ![Duplicate capture of the My listings page](docs/screenshots/item-details.png)<br>**Capture note:** `item-details.png` currently duplicates `my-listings.png`; the item details view is shown at left. |
| ![Borrowing list with overdue and expired examples](docs/screenshots/borrowing.png)<br>**Borrowing:** demo reservation status examples. | ![Lending list with requested, approved, and checked-out examples](docs/screenshots/lending.png)<br>**Lending:** demo request and possession status examples. |

The reservation screenshots show seeded statuses and visible pages; they do not demonstrate a complete browser-tested request-to-return journey.

## Technology stack

| Layer | Implemented technology |
| --- | --- |
| Client | React 19, React Router DOM 7.18.8, TanStack Query, Vite 7.3.8, TypeScript, CSS |
| API | Node.js 22.19.0, Express 5, TypeScript, Zod |
| Data | MongoDB, Mongoose 9, replica-set transactions, Luxon for community-local dates |
| Security | bcrypt, JWT in HttpOnly cookies, Helmet, rate limits, Origin checks |
| Quality | npm workspaces, ESLint, Prettier, Vitest, TypeScript |

Detailed choices and constraints are in [architecture](docs/ARCHITECTURE.md), [database design](docs/DATABASE.md), [security](docs/SECURITY.md), and [API contracts](docs/API.md).

## System architecture

~~~mermaid
flowchart LR
  Browser["React client<br/>Vite development / Express static build"] -->|same-origin API, cookie| API["Express API"]
  API --> Auth["Auth + community access"]
  API --> Catalogue["Items + availability"]
  API --> Lending["Reservations + notifications + dashboard"]
  Auth --> DB[(MongoDB replica set)]
  Catalogue --> DB
  Lending --> DB
  Contracts["Shared contracts package"] -.-> Browser
  Contracts -.-> API
~~~

In development, Vite serves the client on port 5173 and proxies API requests to Express on port 3000. After the production build, Express serves the built client and API from port 3000. The backend connects and verifies required indexes before listening.

## Repository layout

~~~text
ShareNest/
├── client/                 React application and public logo
├── server/
│   ├── src/
│   │   ├── config/         Environment validation
│   │   ├── shared/database/ Connection and index validation
│   │   ├── modules/        Models, auth, items, reservations, dashboard, notifications
│   │   └── scripts/        Index initialization and demo seed
│   └── tests/              Replica-set and HTTP integration tests
├── packages/contracts/     Shared API contract code
├── docs/                   Product, architecture, API, security, testing notes
├── .env.example            Safe configuration template
└── package.json            Workspace scripts
~~~

## Database design

Seven collections store membership, listings, lending state, and history:

~~~mermaid
erDiagram
  COMMUNITIES ||--o{ USERS : has
  COMMUNITIES ||--o{ ITEMS : contains
  USERS ||--o{ ITEMS : owns
  USERS ||--o{ RESERVATIONS : borrows
  ITEMS ||--o{ RESERVATIONS : requested_for
  RESERVATIONS ||--o{ RESERVATION_SLOTS : reserves
  ITEMS ||--o{ RESERVATION_SLOTS : allocated_on
  RESERVATIONS ||--o{ ACTIVITIES : records
  USERS ||--o{ NOTIFICATIONS : receives
  COMMUNITIES {
    ObjectId id PK
    string name
    string timezone
    string inviteCodeHash
  }
  USERS {
    ObjectId id PK
    ObjectId communityId FK
    string email
    string passwordHash
  }
  ITEMS {
    ObjectId id PK
    ObjectId communityId FK
    ObjectId ownerId FK
    ObjectId currentLoanId FK
    string condition
    string listingStatus
  }
  RESERVATIONS {
    ObjectId id PK
    ObjectId itemId FK
    ObjectId borrowerId FK
    string startDate
    string endDate
    string status
  }
  RESERVATION_SLOTS {
    ObjectId itemId FK
    string date
    ObjectId reservationId FK
  }
  ACTIVITIES {
    ObjectId reservationId FK
    string action
  }
  NOTIFICATIONS {
    ObjectId recipientId FK
    boolean read
  }
~~~

User email, hashed community invite code, and the item/date reservation slot each have a required unique index. Dates are ISO calendar dates interpreted in the community timezone. See [database rules](docs/DATABASE.md) for field and index details.

## Reservation and lending lifecycle

~~~mermaid
stateDiagram-v2
  [*] --> REQUESTED
  REQUESTED --> APPROVED: owner approves
  REQUESTED --> REJECTED: owner rejects
  REQUESTED --> CANCELLED: borrower cancels
  REQUESTED --> EXPIRED: request expires
  APPROVED --> CHECKED_OUT: owner hands over
  APPROVED --> CANCELLED: cancellation
  APPROVED --> EXPIRED: approval expires
  CHECKED_OUT --> RETURN_PENDING: borrower initiates return
  RETURN_PENDING --> COMPLETED: owner confirms return
  REJECTED --> [*]
  CANCELLED --> [*]
  EXPIRED --> [*]
  COMPLETED --> [*]
~~~

Overdue is derived from the end date while an item is checked out or awaiting return; it is not a separate persisted state.

## Engineering decisions

- **Approval is transactional.** Reservation status, item version, daily slots, activity, and notification are written together. A failed transaction does not partially approve a request.
- **One item per date.** The unique index on reservation slot (itemId, date) is the final database guard against overlapping approvals. Duplicate-key conflicts become an API conflict response. Reservation-related item writes increment reservationVersion within transactions so competing writes cannot silently bypass the item state.
- **Physical possession is explicit.** Handover sets the item's current loan, and return confirmation clears it. This prevents a second simultaneous handover even if reservation dates differ.
- **Community isolation is enforced by the API.** Membership comes from the current database user, and item/reservation queries are scoped to that community. Private listing pickup information is not exposed in the public catalogue.
- **Condition is recorded over time.** Listings carry the current condition, while reservations capture condition at lending and return.
- **Date windows are bounded.** Community-local dates, inclusive slot allocation, a 30-day request window, and item-specific maximum duration avoid ambiguous timestamps and unbounded booking ranges.

## Prerequisites and local installation

- Node.js **22.19.0** and npm **10.9.3** (the repository pins these versions).
- A MongoDB replica set, including MongoDB Atlas, for transactions.
- Windows PowerShell or a shell with equivalent environment-variable syntax.

From the repository root in PowerShell:

~~~powershell
Copy-Item .env.example .env
npm.cmd ci
~~~

Edit the local root .env with your own values. Do not commit it. The root env file needs an explicit path when running scripts in an npm workspace because the server process runs with the server workspace as its working directory:

~~~powershell
$env:DOTENV_CONFIG_PATH = (Resolve-Path .env).Path
~~~

Set that variable in each PowerShell session that runs a server script. The commands below assume it has been set. The npm.cmd form avoids PowerShell execution-policy issues with npm.ps1.

## Environment variables

The authoritative template is [.env.example](.env.example); it contains empty values and safe local placeholders only.

| Variable | Purpose |
| --- | --- |
| NODE_ENV | development, test, or production |
| PORT | API and built-client port; default 3000 |
| MONGODB_URI | MongoDB replica-set connection URI; keep credentials local |
| MONGODB_DB_NAME | sharenest_dev, sharenest_test, or sharenest_prod, matching NODE_ENV |
| JWT_SECRET | Private signing key of at least 32 UTF-8 bytes |
| APP_ORIGIN | Exact browser origin, for example http://localhost:5173 during Vite development or http://localhost:3000 for the built app |
| SEED_COMMUNITY_INVITE_CODE | Seed-only invite code, at least 16 bytes |
| SEED_DEMO_PASSWORD | Seed-only demo account password, 8–72 bytes |

Production validation requires an HTTPS APP_ORIGIN and a TLS MongoDB URI. The seed script refuses to run in production.

## MongoDB Atlas setup

Create an Atlas cluster with replica-set transaction support, a database user with access to the ShareNest database, and a network access rule for the machine running the app. Put its connection URI in the local root .env as MONGODB_URI and set MONGODB_DB_NAME to sharenest_dev for development. Keep the URI, database password, invite code, and JWT key out of Git and screenshots. The application checks connectivity and required indexes on startup; GET /api/health/ready checks database readiness.

## Initialize the database and demo data

After setting DOTENV_CONFIG_PATH and building, run:

~~~powershell
npm.cmd run build
npm.cmd run indexes:ensure -w @sharenest/server
npm.cmd run seed:demo -w @sharenest/server
~~~

The index script validates the required indexes. The seed script uses a transaction and stable demo identifiers; it can be rerun. It creates Green Valley Community, five users, sixteen items, reservations, activities, and notifications. On rerun, it updates the 16 matching demo listings with corrected categories and local image paths while preserving manually created listings and custom external images. Provide the seed invite code and password through the local env file before running it. See [image sources and rights](docs/IMAGE_ASSETS.md); the generated images represent product types rather than the exact physical demo items.

## Build and run

For the built application on http://localhost:3000, set APP_ORIGIN=http://localhost:3000 in the root .env, set DOTENV_CONFIG_PATH as above, then:

~~~powershell
npm.cmd run build
npm.cmd start
~~~

For development, set APP_ORIGIN=http://localhost:5173. In one PowerShell window, set DOTENV_CONFIG_PATH and run npm.cmd start. In another, run:

~~~powershell
npm.cmd run dev:client
~~~

The Vite client is at http://localhost:5173. Liveness and readiness are at /api/health/live and /api/health/ready on the backend origin.

## Demo accounts and onboarding

The synthetic seed creates Alex, Priya, Rahul, Meera, and Sam with addresses using the pattern name@demo.sharenest.test. All five share the password supplied through SEED_DEMO_PASSWORD; it is intentionally not published here. New users can register, then join Green Valley Community using the SEED_COMMUNITY_INVITE_CODE supplied locally. An invite code is checked against a stored hash. A user belongs to at most one community.

## API overview and Postman

All application endpoints are under /api/v1. The implemented groups are:

| Area | Main endpoints |
| --- | --- |
| Auth/profile/community | /auth/register, /auth/login, /auth/logout, /auth/me, /users/me, /communities/join, /communities/me |
| Listings | /items, /items/mine, /items/:itemId, /items/:itemId/availability, pause/resume/archive actions |
| Reservations | /reservations, /reservations/borrowing, /reservations/lending, /reservations/:id, activities and lifecycle actions |
| Dashboard/notifications | /dashboard, /notifications, /notifications/unread-count, read actions |

Methods, request bodies, response shapes, and access rules are in the [API reference](docs/API.md). Import the [Postman Collection v2.1 file](postman/ShareNest.postman_collection.json) and follow its [execution guide](postman/README.md). It groups all 35 implemented method/path pairs. Set baseUrl and appOrigin to match the running backend, then set demoEmail and demoPassword as local Postman values and log in. Postman's cookie jar carries the HttpOnly session; state-changing requests send Origin. Use a disposable database and select lifecycle branches individually. The collection was schema-validated, but has not been executed against Atlas.

## Authentication and security

Passwords are hashed with bcrypt. Login issues a signed JWT in an HttpOnly, SameSite=Lax cookie; Secure is enabled in production. Protected requests reload the user from MongoDB and check current community membership. If a protected request returns 401, the client clears cached session and protected data and returns to login; login and registration errors remain visible in their forms. The API applies input validation, authentication and ownership checks, Helmet headers, request and login rate limits, Origin validation for state-changing API requests, and a 64 KB JSON body limit. Secrets and password hashes are excluded from API responses. See [security details](docs/SECURITY.md).

## Testing and verified results

The backend uses Vitest with a real MongoDB memory replica set for feasibility, schema/index, seed, and HTTP integration tests. These tests cover the unique booking race and transaction rollback, integrity of all seven models, authentication and community isolation, listings, concurrent approvals, possession, early return, dashboard, and notification privacy. Root scripts available for local checks include:

~~~powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run format:check
npm.cmd run build
npm.cmd run test:feasibility
npm.cmd run test:database
npm.cmd run test:m1
~~~

Final local regression on 2026-12-19: all 5 backend test files passed (9 tests) against isolated replica sets. The production build passed; lint passed after fixing an unused error-handler parameter; npm audit found zero vulnerabilities. The Postman collection passed v2.1 JSON Schema validation. Previously recorded Atlas connectivity/ping, required indexes, synthetic seed, both health endpoints, browser login, and listing retrieval remain valid evidence. There is no measured coverage percentage, performance benchmark, deployment verification, or full browser workflow result. See [testing notes](docs/TESTING.md) and [progress](PROGRESS.md).

## AI-assisted development and Code0

AI assistance was used during implementation and documentation review. No authenticated Frigga Code0 session transcript or output has been provided for this repository. The five requested Code0 activities and independently verified code findings are recorded in [Code0 experience](docs/CODE0_EXPERIENCE.md); Code0-specific findings remain pending and must be filled from genuine extension use before claiming that experience.

## Known limitations and next steps

The app has not been verified as deployed, and full browser journeys beyond login and listing retrieval have not been evidenced. Submission screenshots are included, although `item-details.png` duplicates `my-listings.png`; genuine Code0 session evidence is still needed. The Postman collection has been structurally validated but its workflows have not been executed as a submission demonstration. Further improvements could include broader browser automation, accessibility review, operational monitoring, and deployment verification. See [known limitations](docs/KNOWN_LIMITATIONS.md) and the [deployment plan](docs/DEPLOYMENT.md).
