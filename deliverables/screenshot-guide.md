# SplitEase Screenshot Checklist and Capture Guide

## Capture checklist

Use fresh test-only data. Capture one unobstructed image per item and save as PNG under `deliverables/screenshots/`.

- [ ] `01-landing.png` — public landing page.
- [ ] `02-registration.png` — registration form before submission, with no password value visible.
- [ ] `03-login.png` — login form before submission, with no password value visible.
- [ ] `04-dashboard.png` — authenticated dashboard with groups, balance summary, outstanding amounts, and recent expenses.
- [ ] `05-group-members.png` — group detail with owner/member list and membership controls.
- [ ] `06-expense-form.png` — expense form with selected participants and server-compatible split preview.
- [ ] `07-expense-history.png` — expense list/details showing payer, category, date, and INR total.
- [ ] `08-balances.png` — member balances and pairwise who-owes-whom amounts before repayment.
- [ ] `09-settlement-recorded.png` — settlement history and updated balances after a valid test repayment.
- [ ] `10-analytics.png` — analytics filters, monthly totals/trend, category and group breakdowns, and recent expenses.
- [ ] `11-csv-export.png` — Analytics page with the CSV download success message. Optionally include a separate screenshot of the downloaded test CSV opened in a spreadsheet.

## Safe capture steps

1. Start MongoDB, backend, and frontend using the project's normal local setup. Prefer an isolated local test database or a private Atlas test database populated only with synthetic records. Do not point screenshot preparation at a personal or production database.
2. Register two synthetic accounts such as `demo-owner@example.test` and `demo-roommate@example.test`, create a demo group, add the roommate, record a shared expense, and create a partial settlement. Do not reuse a real person's name/email or a real password.
3. Visit `http://localhost:5173/` for the landing page, then `/register` and `/login` for public authentication views. Sign in using the synthetic account through the app UI.
4. Capture `/dashboard`, `/groups`, the group detail URL, its `/balances` page, and `/analytics`. Use the app's navigation to move between them; wait for loading indicators to finish and verify each screen shows the expected real test data.
5. For the settlement image, record a payment no greater than the displayed pairwise debt, then verify the settlement appears and balances change before capture. For CSV, click Export CSV and capture the visible success state; verify the download exists before claiming export evidence.
6. Resize the browser to a useful desktop width before capturing. If responsive mobile evidence is desired, capture a second screenshot at a narrow viewport and note the viewport size in the filename/caption.
7. Review each image before submission. Remove screenshots that expose bearer tokens, refresh cookies, passwords, environment values, real contact information, browser autofill, or unrelated desktop content.

## Current capture status

No application screenshots are included yet. A running app with configured database access and a synthetic signed-in session is required for the protected pages. The screenshot checklist above describes the remaining manual capture work; do not treat the checklist as evidence that a screenshot was taken.
