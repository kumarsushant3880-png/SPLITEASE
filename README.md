# SplitEase — Roommate Expense Splitter

SplitEase is a MERN-stack college capstone project for tracking shared flat expenses. Authentication, roommate groups, expense management, balances, repayment records, spending analytics, and CSV expense export are implemented. Render and Vercel deployment configuration is prepared; no live deployment is claimed until the provider setup is completed and verified.

## Technology

- React and Vite frontend
- Node.js and Express backend
- MongoDB Atlas with Mongoose
- React Router for client-side navigation

## Prerequisites

- Node.js LTS and npm
- MongoDB Atlas account and a database connection string for local backend use
- Git

## Project layout

```text
backend/       Express API foundation and MVC folders
frontend/      Vite React application
docs/          API documentation, planned ER diagram and screenshots
postman/       Planned Postman API collection
```

## Setup

Install backend dependencies:

```bash
cd backend
npm install
```

Install frontend dependencies:

```bash
cd frontend
npm install
```

Create local environment files by copying `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env`. Set a private MongoDB connection string and a randomly generated access-token secret of at least 32 characters in `backend/.env`. Never commit `.env` files or paste credentials into documentation or screenshots.

Start the backend after configuring `MONGODB_URI`:

```bash
cd backend
npm run dev
```

Start the frontend in another terminal:

```bash
cd frontend
npm run dev
```

The backend exposes `GET /api/health` and authentication endpoints under `/api/v1/auth`. See the authentication section below.

## Environment variable names

Backend: `NODE_ENV`, `PORT`, `MONGODB_URI`, `CLIENT_ORIGIN`, `ACCESS_TOKEN_SECRET`, `ACCESS_TOKEN_TTL`, `REFRESH_TOKEN_TTL`, `AUTH_RATE_LIMIT_WINDOW_MS`, `AUTH_RATE_LIMIT_MAX`.

Frontend: `VITE_API_BASE_URL`.

Example files contain placeholder values only. Store actual credentials in ignored local environment files or deployment-provider environment settings.

## Authentication API

- `POST /api/v1/auth/register` — create a member account; public registration cannot set a role.
- `POST /api/v1/auth/login` — verify credentials and issue an access token plus an HttpOnly refresh cookie.
- `POST /api/v1/auth/refresh` — rotate the refresh session; send the refresh cookie and the configured frontend Origin.
- `POST /api/v1/auth/logout` — revoke the current refresh session and clear its cookie.
- `GET /api/v1/auth/me` — return the authenticated user's public profile; requires `Authorization: Bearer <access token>`.

Passwords are bcrypt-hashed. Refresh tokens are opaque random values; only their SHA-256 hashes are stored. Refresh rotation uses a MongoDB transaction, so the configured deployment must support transactions (MongoDB Atlas does). In development the cookie is HttpOnly and SameSite=Lax; production uses Secure, HttpOnly and SameSite=None so a separately hosted frontend can send the cookie. Cookie-authenticated refresh/logout also require the exact configured Origin.

## Groups API

All group routes require `Authorization: Bearer <access token>`. Group responses contain only group names, owner/member IDs, names and emails; password hashes and session data are not selected or serialized.

- `POST /api/v1/groups` with `{ "name": "Maple Flat" }` creates a group; the caller becomes owner and member. Returns `201`.
- `GET /api/v1/groups` lists only groups the caller belongs to.
- `GET /api/v1/groups/:groupId` returns details to current members. A non-member receives `404`.
- `PATCH /api/v1/groups/:groupId` with `{ "name": "New Name" }` renames the group; owner only.
- `POST /api/v1/groups/:groupId/members` with `{ "email": "roommate@example.com" }` adds an existing account; owner only. Duplicate membership returns `409`.
- `DELETE /api/v1/groups/:groupId/members/:userId` removes a non-owner member; owner only. Transfer ownership before trying to remove the owner.
- `POST /api/v1/groups/:groupId/transfer-ownership` with `{ "userId": "<member id>" }` transfers ownership to a current member; owner only.

Group names are trimmed and limited to 2–80 characters. Unknown request fields (including attempted owner assignments) are rejected. A member referenced by any recorded expense or settlement cannot be removed; this keeps financial history attached to its participants. There is no admin override for this rule.

## Expenses API

See [docs/api.md](docs/api.md) for full examples. Expense routes live under `/api/v1/groups/:groupId/expenses`. Create and update request amounts are rupee values (up to two decimal places); the backend converts them to integer paise. Shares use integer division and give remainder paise to participant IDs in ascending order. The payer must be a selected participant, and every payer/participant must be a current group member. Only the expense creator or group owner may update/delete, and edits/deletes return `409` after any repayment exists in that group. Split values and creator identity are always server-calculated.

## Balances and settlements

Each group's Balances page calculates paid totals, expense shares, net balances and pairwise debts from saved expense shares and settlement records. Opposing obligations between the same two members are netted into one direction. Repayments are accepted only up to the payer's current net pairwise debt to the selected receiver. They are stored in integer paise and cannot be edited or deleted. Settlement writes use a MongoDB transaction and an idempotency key; configure MongoDB Atlas or another replica-set/sharded deployment. See `docs/api.md` for routes and request examples.

## Analytics and CSV export

The authenticated Analytics page reports full group spending or the signed-in member's participant shares over a UTC month or date range. It includes totals, category and group breakdowns, monthly trends, and recent expenses. Settlement payments are not expenses and are excluded. `GET /api/v1/reports/export.csv` exports full group expense totals, payer, participants, and paise-calculated shares; group and date filters are applied server-side. CSV text is escaped and spreadsheet formula prefixes are neutralized. See [docs/api.md](docs/api.md) for filters and response shapes.

## Remaining project work

- Finish the submitted Postman collection and add API screenshots
- Add the database ER diagram under `docs/`
- Deployment or recorded demo, plus final README screenshots

## Checks and testing

Run `npm test` in `backend` for authentication, group, expense, balance, settlement, reporting, and CSV API tests, `npm run check` for backend JavaScript syntax checks, and `npm run build` in `frontend` for a production build. The submitted Postman collection and screenshots remain documentation tasks.

## API documentation

Authentication and group endpoint documentation is included above. Expense request/response examples are in `docs/api.md`.

## Database schema / ER diagram

Planned location: `docs/er-diagram.png`. The diagram will be added with the data-model implementation.

## Screenshots

Implementation screenshots will be added under `docs/screenshots/` as features are completed.

## Deployment or recorded demo

See [docs/deployment.md](docs/deployment.md) for the exact Render, Vercel, and MongoDB Atlas settings supported by this codebase. The repository includes a Render Blueprint, a Vercel SPA rewrite, and no real credentials. You still need to connect the repository in each provider, enter the private Atlas connection URI, configure the Vercel and Render domains, allow Render's outbound IP ranges in Atlas, and verify the deployed app. No deployment URL is claimed yet.
