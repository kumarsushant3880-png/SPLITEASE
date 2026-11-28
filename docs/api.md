# SplitEase API

All routes use JSON. Group, expense, and reporting routes require `Authorization: Bearer <accessToken>`. API errors use `{ "message": "..." }`, with optional field `details` for input validation.

## Groups and expenses

The caller must be a current group member to read or create group expenses. Only the expense creator or group owner can update or delete one. Payer and every participant must be current members; the payer must be included in participants. The server sets `createdBy` and calculates all shares; client-supplied `createdBy` or `splits` are rejected.

### Create expense

`POST /api/v1/groups/:groupId/expenses`

```json
{
  "title": "Shared groceries",
  "amount": 10.00,
  "category": "Groceries",
  "paidBy": "<member-user-id>",
  "participants": ["<member-user-id>", "<another-member-id>"],
  "expenseDate": "2026-11-28T12:00:00.000Z"
}
```

`amount` is a rupee number with at most two decimal places. The backend converts it to integer paise (`₹10.00` becomes `1000` paise), rejects invalid precision and unsafe totals, and never performs financial arithmetic in floating-point rupees.

The total paise are divided equally. The integer quotient goes to each participant; remaining paise are assigned one each in ascending user-ID order. Example: 1000 paise split between three users produces 334, 333, and 333 paise. Shares always sum exactly to the total.

Successful response (`201`):

```json
{
  "expense": {
    "id": "<expense-id>",
    "group": "<group-id>",
    "title": "Shared groceries",
    "amountPaise": 1000,
    "amountRupees": 10,
    "category": "Groceries",
    "paidBy": { "id": "<member-user-id>", "name": "Asha", "email": "asha@example.com" },
    "participants": [],
    "splits": [{ "user": { "id": "<member-user-id>", "name": "Asha", "email": "asha@example.com" }, "amountPaise": 500, "amountRupees": 5 }],
    "expenseDate": "2026-11-28T12:00:00.000Z",
    "createdBy": { "id": "<member-user-id>", "name": "Asha", "email": "asha@example.com" }
  }
}
```

### List, get, update, delete

- `GET /api/v1/groups/:groupId/expenses?page=1&limit=10&category=Groceries&from=<ISO-date>&to=<ISO-date>` — paginated list. All filters are optional; valid categories are Food, Groceries, Rent, Utilities, Transport, Shopping, Entertainment and Other. Date bounds are inclusive.
- `GET /api/v1/groups/:groupId/expenses/:expenseId` — show one expense to a current group member.
- `PATCH /api/v1/groups/:groupId/expenses/:expenseId` — replace the editable fields using the same body as create; creator or group owner only. Shares are recalculated.
- `DELETE /api/v1/groups/:groupId/expenses/:expenseId` — delete; creator or group owner only. Returns `204`.

Invalid IDs/fields return `400`; non-members receive `404`; unauthorized member edits receive `403`. Responses serialize only user ID, name and email, never credential/session fields. After a group has any settlement history, expense update and delete requests return `409` so a completed repayment cannot be made inconsistent by rewriting old expenses.

## Balances and settlements

All three routes require a valid bearer access token and current membership in the requested group. A group mismatch or non-member access returns `404`.

- `GET /api/v1/groups/:groupId/balances` returns `totalExpensePaise`, `members` with `paidPaise`, `sharePaise`, `netPaise`, `amountOwedPaise`, and `amountReceivablePaise`, plus pairwise `debts`. Opposite obligations between a pair are netted, so the response contains at most one direction for each member pair. Positive net means receivable; negative net means owed.
- `GET /api/v1/groups/:groupId/settlements` returns immutable repayment history, newest first.
- `POST /api/v1/groups/:groupId/settlements` records a repayment. Amount is a positive rupee JSON number with up to two decimals; it is converted to paise server-side. The payer (`from`) must owe the receiver (`to`) an equal or greater outstanding net pairwise debt after opposing expense obligations are offset.

Example request:

```json
{
  "from": "<debtor-user-id>",
  "to": "<creditor-user-id>",
  "amount": 25.50,
  "note": "UPI repayment",
  "idempotencyKey": "<unique-request-key>"
}
```

The idempotency key is unique per group. Retrying the identical request returns its original settlement; reusing a key with different payment details returns `409`. Database transactions serialize settlement writes by updating a group ledger version and rechecking the debt inside the transaction. Startup requires a replica set or supported sharded MongoDB deployment; standalone MongoDB is not supported for this feature. Unsupported transaction errors return `503`. Settlement records are not edited or deleted.

## Reports and CSV export

All report routes require `Authorization: Bearer <accessToken>`. A report only includes active groups the caller currently belongs to. Supplying another group's valid `groupId` returns `404`, so group existence is not disclosed. Invalid filters return `400`.

### Shared filters

Each report endpoint accepts the same optional query filters:

- `month=YYYY-MM` selects one UTC calendar month.
- `from=YYYY-MM-DD&to=YYYY-MM-DD` selects inclusive UTC calendar days. Supply both dates; ranges are limited to five years.
- `groupId=<group-id>` limits the result to one group the caller belongs to.
- `basis=group|personal` selects full group expense totals or the caller's saved participant shares. The default is `group`.

Omitting period filters selects the current UTC calendar month. Month and date-range filters cannot be combined. Dates are intentionally interpreted as UTC date boundaries on every platform.

### JSON reporting endpoints

- `GET /api/v1/reports/summary` returns the selected-period `totalPaise` and expense count, current and previous calendar month totals, a comparable percentage change, the highest category, and up to eight recent expenses. It also returns full `currentMonth` and `previousMonth` totals. `monthChangePercent` compares current month-to-date against the same number of UTC calendar days in the previous month; it is `null` if that comparison period has no spending. Each recent row includes the full `amountPaise`, the caller's `sharePaise` when they participated, and `reportedAmountPaise` for the chosen basis. The response also includes `currentMonthToDate` and `previousMonthToDate`, including the compared day count.
- `GET /api/v1/reports/categories` groups selected-period records by category and returns `totalPaise` and `expenseCount` per category.
- `GET /api/v1/reports/monthly` groups records by UTC `YYYY-MM` and returns `totalPaise` and `expenseCount` for each month in the selected period.
- `GET /api/v1/reports/groups` returns the selected-period total and expense count for each matching group.

Example (my personal share for one month in one group):

```http
GET /api/v1/reports/summary?month=2026-03&groupId=<group-id>&basis=personal
Authorization: Bearer <accessToken>
```

The database aggregates saved `Expense` documents. Full-group basis sums each document's `amountPaise` once. Personal basis unwinds embedded splits and matches the authenticated user's split, so it sums only their share and does not multiply expenses by participant count. Settlements are stored separately and never increase expense totals. Category and monthly/group breakdowns use aggregation pipelines; the expense `{ group, expenseDate, _id }` index supports the group/date filter.

### CSV export

`GET /api/v1/reports/export.csv` accepts the same period and group filters and downloads a UTF-8 CSV with a BOM for spreadsheet compatibility. It always exports each selected group's full expense record (not the selected `basis`): date, group, description, category, total amount in INR, payer, and each participant's share. Groups outside the authenticated user's membership are never queried. Fields are quoted with doubled embedded quotes; text beginning with spreadsheet formula characters (including after leading control/space characters) is prefixed with an apostrophe before quoting. Repayments are not included as expense rows.

Example:

```http
GET /api/v1/reports/export.csv?from=2026-03-01&to=2026-03-31&groupId=<group-id>
Authorization: Bearer <accessToken>
```
