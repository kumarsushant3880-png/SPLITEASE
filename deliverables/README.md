# SplitEase Capstone Submission Deliverables

This folder contains an importable Postman collection, a sanitized example Postman environment, and the application's verified data model documentation.

## Contents

- `SplitEase.postman_collection.json` — requests for the current authentication, group, expense, balances, settlement, analytics, and export routes.
- `SplitEase.postman_environment.example.json` — local-only example variables. It contains no real token, password, database URI, or secret.
- `splitease-data-model.mmd` — editable Mermaid ER source checked against `backend/src/models/`.
- `splitease-data-model.svg` — rendered, scalable version of the same model, with embedded expense splits distinguished from collections.
- `screenshot-guide.md` — checklist and safe instructions for capturing the required UI evidence.

## Import and run the Postman collection

1. Start the backend against a local/test database or a private Atlas test database. Configure the backend `.env` locally; never paste it into Postman, screenshots, or this folder.
2. In Postman, import `SplitEase.postman_collection.json` and `SplitEase.postman_environment.example.json`.
3. Select **SplitEase Local (example values)** as the active environment. Confirm `baseUrl` is `http://localhost:5000/api` and `clientOrigin` is `http://localhost:5173` for the default local ports.
4. Change the example email addresses to new `example.test` addresses for each fresh run, and set test-only passwords in the local environment. Those example values are not accounts until you explicitly run the registration requests.
5. Run requests in folder order and top to bottom. Registration/login save access tokens and IDs into the selected environment; Postman keeps the refresh cookie in its cookie jar. Do not export or commit an environment after tokens have been populated.
6. The ownership transfer request is last among group mutations. The temporary expense deletion and eligible member removal must run before any settlement/expense history makes those operations return `409`.
7. The settlement retry uses the same idempotency key and asserts that the API returns the original settlement. CSV export asserts the response type and attachment header.

Registration emails must be unused. To repeat the full sequence, use fresh `example.test` addresses and a clean test database, or sign in with the existing owner and manually skip the registration request. Never use real customer or roommate data for a class demo.

### API coverage in the collection

The collection follows the actual backend route files: `/api/v1/auth/{register,login,refresh,logout,me}`, `/api/v1/groups` and its membership/expense/balance/settlement routes, and `/api/v1/reports/{summary,categories,monthly,groups,export.csv}`. There is no user profile update endpoint in the current implementation; `GET /api/v1/auth/me` is the account endpoint. Request bodies match the current Zod validators. The protected owner-action request uses the roommate token and expects `403`; auth requests use no bearer token and refresh/logout include the configured `Origin`.

## View or render the ER diagram

Open `splitease-data-model.mmd` in a Mermaid-compatible Markdown preview/editor. To regenerate a Mermaid-rendered SVG with Mermaid CLI from the repository root, run:

```bash
npx --yes @mermaid-js/mermaid-cli -i deliverables/splitease-data-model.mmd -o deliverables/splitease-data-model.svg -b transparent
```

The checked-in SVG is already rendered and viewable directly. The model includes the five Mongoose models (`User`, `RefreshSession`, `Group`, `Expense`, `Settlement`), stored under the default collection names `users`, `refreshsessions`, `groups`, `expenses`, and `settlements`. `Expense.splits[]` is shown separately only to explain its embedded subdocument shape; it is not a collection and has no `_id`.

## Screenshots

See `screenshot-guide.md` for the screen list, suggested filenames, and manual capture steps. Screenshots are not fabricated. Capture them from a running application with test-only data and avoid showing tokens, environment files, real email addresses, or database settings.

## Verification notes

The Postman JSON and environment export are machine-readable JSON. Their paths, verbs, response assertions, and field names were checked against the current backend routes, controllers, and validators. The ER source and SVG were checked against the current Mongoose schemas and references. This documentation does not claim that the requests have been executed in Postman or that the application is deployed.
