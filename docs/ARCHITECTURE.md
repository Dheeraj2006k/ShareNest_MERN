# Architecture
Single-origin modular monolith; npm workspace monorepo. React/Vite/TS, Tailwind/shadcn, Lucide, React Router, TanStack Query, React Hook Form; Express 5/TS, Mongoose/Atlas, Zod, Luxon, bcrypt, jsonwebtoken, cookie-parser, Helmet, express-rate-limit, Pino/pino-http. Vitest, Supertest, mongodb-memory-server replica set; ESLint/Prettier. Render serves built React and API; Vite proxy in dev.

```
client/src/{app,features,components/{ui,layout,common},pages,hooks,lib,styles}
server/src/{config,modules,middleware,shared/{database,errors,http,security,utils},routes,scripts,types}
server/src/{app.ts,server.ts}
server/tests/{unit,integration,fixtures,helpers}
packages/contracts/src/
docs/decisions/
postman/
.github/workflows/
```
Modules auth, users, communities, items, reservations, activities, notifications, dashboard. Typical module routes/controller/service/model/validation/mapper/types/index; consolidate small modules. Reservations owns models reservation/slot, services reservation/availability/lending/expiration, domain state/policy/date-range. Public module interfaces only; avoid direct imports of foreign models. For archive/approval coordination use a narrow orchestration boundary importing both public interfaces, not circular dependencies. Shared contracts contains public schemas/enums/DTOs only, no server dependencies. app.ts constructs Express; server.ts connects/verifies indexes/listens/shuts down. Dashboard uses bounded parallel independent reads, never parallel operations inside transaction.
