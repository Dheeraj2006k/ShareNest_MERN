# Architecture
ShareNest is an npm workspace modular monolith. The implemented stack is React 19, Vite 7, TypeScript, CSS, Lucide, React Router DOM 7, and TanStack Query on the client; Express 5, Mongoose 9, Zod, Luxon, bcrypt, jsonwebtoken, cookie-parser, Helmet, and express-rate-limit on the server. Tests use Vitest, native fetch for HTTP integration, and an isolated MongoDB memory replica set. Express serves the built React client and API from one origin; Vite proxies /api in development. Render is a deployment plan, not a verified deployment.

```
client/src/{main.tsx,api.ts,style.css}
server/src/{config,modules,shared/database,scripts,app.ts,server.ts}
server/tests/{replica-set,database-lifecycle,m1-integrity,m2-m3-http,m4-m6-http}.test.ts
packages/contracts/src/
docs/
```
Modules cover auth, users, communities, items, reservations, activities, notifications, and dashboard. Reservations own the state and date utilities. Shared contracts contain public contract code without server dependencies. app.ts constructs Express; server.ts connects, verifies indexes, listens, and shuts down. Dashboard uses bounded independent reads; operations inside a MongoDB transaction remain sequential.
