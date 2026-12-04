# System design

The source of truth for how this app works. If the code and this document
disagree, one of them is wrong: fix whichever it is, in the same change.

Every change that alters behaviour, data, the API, or a rule in
[Rules](#rules) updates this file in the same commit. A change that would break
one of the rules is a decision for the owner, not a refactor: raise it before
building it.

## What it is

A personal budgeting app for one household. Plan an amount per category each
month, track the bills due each month, log income and spending, and see where
the money went: per category, per credit card, per paycheck, and over time. One shared budget for everyone on an
email allowlist. Installs on a phone as a full-screen app (PWA).

## Stack

| Layer | What |
| --- | --- |
| Client | React 19, Vite, TypeScript, Tailwind v4, shadcn/ui (Radix), React Router 7, TanStack Query 5, d3-sankey, vaul (bottom sheets), sonner (toasts), date-fns |
| Server | Express 5 on Node 24, raw SQL through `pg` (no ORM) |
| Auth | better-auth with Google sign-in, sessions stored in Postgres |
| Database | Postgres: Neon in production, local Postgres in development |
| Hosting | Vercel: static client plus one serverless function for `/api/*` |
| Tests | Vitest, for the pure logic in `src/lib/` |

## Layout

```
api/index.js            Vercel function: re-exports the Express app
server/
  app.js                Express app: auth routes, session check, routers, error handler
  index.js              Local dev server on :5001
  auth.js               better-auth setup, allowlist, requireSession middleware
  db.js                 pg Pool (DATABASE_URL or local), DATE parsed as 'YYYY-MM-DD'
  validation.js         Request checks shared by routes
  routes/               categories, bills, cards, transactions, budgets, reports
  migrations/NNN_*.sql  Schema, applied in order by scripts/migrate.js
src/
  App.tsx               Routes
  pages/                Overview, Budget, Transactions, Trends, Categories
  components/           Layout, forms, pickers, charts (components/ui is shadcn)
  hooks/useBudgetData.ts  Every query and mutation (React Query)
  lib/                  Pure logic: money, month, totals, schedule, statements, cards
  types.ts              Shapes the API returns
  validation.ts         Client copies of server checks
vite.config.ts          Dev proxy /api -> :5001, PWA / service worker
vercel.json             Rewrites: /api/* -> function, everything else -> index.html
```

## Request flow

1. The browser calls `/api/...`. In dev Vite proxies it to Express on :5001; on
   Vercel a rewrite sends it to `api/index.js`, which is the same Express app.
2. `/api/auth/*` goes to better-auth, mounted before `express.json()` because it
   parses its own bodies.
3. Every other `/api` route passes `requireSession`: a valid session for an
   email on `ALLOWED_EMAILS`, or it answers 401.
4. Routes check input with `server/validation.js`, run parameterised SQL, and
   answer JSON. Errors are `{ error: "message for a person" }` with a 4xx code;
   anything unexpected is logged and answered with a 500 `{ error }`.
5. On the client, `src/lib/api.ts` throws an `ApiError` carrying the server's
   message (or an offline message), which pages show in a toast.

## Data model

All tables live in the `budget` schema. That schema shares a database with
another app (job-tracker's `jobs` schema), and the better-auth tables (`user`,
`session`, `account`, `verification`) are shared with it too.

### `categories`

| Column | Notes |
| --- | --- |
| `id` | uuid |
| `name` | unique, non-blank, at most 40 characters |
| `kind` | `income` or `expense`. Sets which way the category's money normally flows |
| `color` | `#rrggbb` |
| `archived` | hidden from pickers and new plans; history kept |
| `sort_order` | drag-and-drop order within its kind |
| `pay_date` | income only: one payday; paydays repeat every 14 days both ways from it |
| `paycheck_cents` | income only, > 0: what each paycheck brings |

Constraints in the database enforce that `pay_date` and `paycheck_cents` are
only on income categories. (Bills used to be expense categories with a
`due_day`; migration 009 moved them to their own table.)

### `bills`

Something due on the same day each month, paid from an expense category.
Several bills can share a category (Electric, Water and Internet under
Utilities).

| Column | Notes |
| --- | --- |
| `id`, `name` (unique), `archived`, `sort_order` | as for categories |
| `category_id` | required; must be an `expense` category (checked by the route) |
| `amount_cents` | > 0, or null when the amount varies |
| `due_day` | required, 1–31 |

`UNIQUE (id, category_id)` exists so transactions can check their bill against
their category.

### `cards`

Credit cards a transaction can be charged to.

| Column | Notes |
| --- | --- |
| `id`, `name` (unique), `color`, `archived`, `sort_order` | as for categories |
| `statement_day` | the statement closes this day each month (1–31) |
| `payment_day` | the statement is due on the first of these days after it closes |

`statement_day` and `payment_day` are set together or both left empty. A card
with both is a **billed card** (see [Credit cards](#credit-cards)).

### `transactions`

| Column | Notes |
| --- | --- |
| `id` | uuid |
| `date` | `date`; which month it counts in |
| `amount_cents` | integer, **not zero**. Positive is the category's normal direction; negative runs the other way (a refund on an expense, a reversal on income) |
| `category_id` | required; the category's `kind` says in or out |
| `card_id` | optional; null means cash or debit |
| `bill_id` | optional; the bill this paid. A foreign key on `(bill_id, category_id)` makes it one of the transaction's category's bills |
| `payee`, `note` | optional text, at most 200 and 500 characters |
| `created_at` | when it was entered; for "recently used" ordering |
| `sort_time` | its order within its day, latest first. Starts as when it was entered (migration 010 copied `created_at`); dragging gives the day new times in the dropped order, and moving it to another date puts it at that day's top |

### `budgets`

The plan. One row per `(month, category_id)`. `month` is always the 1st of the
month, and `planned_cents` is ≥ 0.

**A row puts the category on that month's plan, even at zero.** A category
without a row isn't on the plan. It still appears in the month's lines if it has
transactions that month, flagged `in_plan: false`, so the totals add up.

### `schema_migrations`

The names of the migration files that have been applied.

## Money and dates

- **Money is integer cents** in the database, the API and the client.
  `src/lib/money.ts` is the only place it becomes text: `formatCents`, where a
  negative amount gets a real minus sign (`−$5.00`). What people type is parsed
  as text, not as floats (`parseDollarsToCents`).
- **Amount inputs type like a cash register** (`useAmountField`,
  `formatAmountTyping`): the decimal point is always there and digits fill in
  from the right, so typing `10` is $0.10 and `1000` is $10.00, with commas
  added as you go. Only digits count (phones get the number pad); clearing
  every digit leaves the field empty. Pasting a written amount (`12.50`,
  `$1,200`) takes it as dollars.
- **Dates are `'YYYY-MM-DD'` strings** and months are `'YYYY-MM'` strings,
  everywhere: in the database driver (DATE columns are not turned into JS
  Dates), the API, the URL and query keys.
- A day past a month's end (the 31st in April) falls on the month's last day.
  This applies to bills' due days and to card statement and payment days.

## Domain rules

### Month totals (`src/lib/totals.ts`)

For one month, worked out from its budget lines (one per category):

- **Income** is the sum of income categories' actuals. **Spent** is the sum of
  expense categories' actuals. Negative transactions net against their category.
- **Planned** is the sum of the expense plans. **Planned income** is the sum of
  the income plans.
- **Left to spend** is planned minus spent. When it's negative, the screen shows
  "Over plan".
- **Available** is the carry-over plus the planned income (or the actual income
  when there's no income plan).
- **Left over** is the carry-over plus income minus spent.
- **Over count**: expense categories with a plan above 0 whose actual is higher
  than the plan.

### Carry-over (`GET /api/carryover/:month`)

What every earlier month left behind: all income minus all spending dated before
the month. It is a running balance worked out from actual transactions, not from
plans. A surplus adds to what's available and to what's left over; a deficit
comes off both and keeps carrying forward until income covers it.

### Plans

- A month's plan lists only the categories added to it. Categories can be added
  (each starts at $0), removed (the plan row goes; its transactions stay; Undo
  restores the amount it had), or copied from another month. Copying brings that
  month's active categories and amounts, and never overwrites amounts already
  set.
- **Paycheck income**: an income category on the plan with a `pay_date` and a
  `paycheck_cents`, and a plan of 0, is expected to bring paycheck × the number
  of paydays in the month (`withPaycheckIncome`, client-side,
  `planned_from_paychecks: true`). Typing a plan amount overrides it.
- **Bill plans**: an expense category on the plan with a plan of 0 is expected
  to need the sum of its active bills' amounts (`withBillPlans`, client-side,
  `planned_from_bills: true`). Bills whose amount varies add nothing. Typing a
  plan amount overrides it.
- Paycheck amounts belong to the category, so changing one on the Budget page
  changes it for every month. Bills are edited on the Categories page.

### Bills

- A bill belongs to one expense category. Plans, actuals, totals, trends and
  the cash-flow chart stay per category; a bill's payments are ordinary
  spending in its category.
- A transaction pays a bill when its `bill_id` is set. The transaction sheet
  offers the picked category's bills, and picks the only one when the category
  has exactly one. Changing a transaction's category drops a bill that isn't
  the new category's.
- **Paid**: the month's payments to it reach its amount; with no amount, once
  anything was paid (`billPaid`). What it takes in a month is its amount, or
  what was paid if that's more (`billAmount`).
- A month's budget lines carry each category's bills (`bills`, with
  `paid_cents` for the month): the active ones, plus archived ones paid that
  month. Like everything else on the plan, a bill only shows in a month its
  category is on the plan or has activity.
- A bill that has payments can't move to another category, and is archived
  rather than deleted. Deleting an unused category deletes its bills.

### Paycheck plan (`src/lib/schedule.ts`, `PaycheckPlan.tsx`)

Answers "does each paycheck cover what's due before the next one?" Shown on
Overview and Budget when the month has paydays.

- The month is cut into periods that start at each payday. The days before the
  first payday are their own period, unless nothing happens in them, in which
  case they join the first period.
- Income on the plan is split evenly across its paydays. Income without a
  schedule counts from the 1st. A paycheck is marked received once actuals
  cover it.
- Each bill lands in the period its due date falls in, for `billAmount`, marked
  paid by `billPaid`.
- **Without billed cards**: what each expense category plans beyond its bills
  is everyday spending, shared across the periods by their number of days.
- **With billed cards** ("cash mode"): the plan follows cash. What was owed on
  cards before the 1st is part of the opening balance. Card statements are paid
  on their due dates. Spending on a billed card waits for that card's payment,
  and the part of a bill paid on one leaves with the card payment, not on the
  due date. Cash and unbilled-card spending that paid no bill comes out on the
  day it happened.
- Each period's closing balance is its opening balance plus income, minus bills,
  card payments and everyday spending. The closing balance rolls into the next
  period, and a negative one is a shortfall.

### Credit cards

- `card_id` is optional on a transaction. A card that has transactions can only
  be archived, not deleted.
- **Spending counts in the month it happens, whichever card it was on.** The
  card only changes *when the cash leaves*.
- **Billed cards** (`src/lib/statements.ts`): a statement covers the charges
  after the previous closing day, up to and including this one. It is due on the
  first `payment_day` after it closes and is taken as paid in full on that day.
  A card without billing days counts as cash on the day of each charge.
- `GET /reports/cards` gives the month's spending per card and category, for
  "By card" grouping. `GET /reports/card-activity` gives spending per day, card,
  category and bill from two months before the month to its end, which is enough to
  rebuild every statement open or due in the month. Both cover expense
  categories only.
- `CardSpending` shows each billed card's state today: the closed statement
  still to pay, what's been charged since, and the total owed.

### Cash-flow chart (`cashflowGraph`, `CashflowSankey.tsx`)

A Sankey diagram: income (plus any carried-in surplus) → "This month" →
spending (plus any carried-in deficit) → "Left over", or a "Shortfall" source
when spending beats income. Each line flows by the sign of its net actual: an
expense category whose refunds outweigh its spending flows *in*. The two sides
always balance. With "By card", spending is grouped per card instead of per
category (`linesByCard`).

### Trends (`GET /reports/trend`)

Actual totals per month and category, plus each month's planned expense total,
for at most 24 months. The chart is stacked spending bars with the plan as a
tick. Averages count only months that have activity.

## API

Everything is under `/api`, uses JSON, and needs a session, except `/api/auth/*`.

| Method | Path | Does |
| --- | --- | --- |
| GET | `/categories` | All categories, with `last_used` and `in_use` |
| POST | `/categories` | Create one (`name`, `kind`, `color`, optional schedule fields) |
| PUT | `/categories/order` | `{ ids }`, top first, sets `sort_order` |
| PATCH | `/categories/:id` | Partial update; `null` clears a schedule field |
| DELETE | `/categories/:id` | Only when unused (409 otherwise: archive instead) |
| GET | `/bills` | All bills, with `in_use` |
| POST | `/bills` | Create one (`name`, `category_id`, `due_day`, optional `amount_cents`) |
| PUT | `/bills/order` | `{ ids }` |
| PATCH | `/bills/:id` | Partial update; `amount_cents: null` means it varies. 409 moving a paid bill to another category |
| DELETE | `/bills/:id` | Only when nothing paid it (409 otherwise: archive instead) |
| GET | `/cards` | All cards, with `last_used` and `in_use` |
| POST | `/cards` | Create one |
| PUT | `/cards/order` | `{ ids }` |
| PATCH | `/cards/:id` | Partial update; billing days are sent as a pair |
| DELETE | `/cards/:id` | Only when unused (409 otherwise) |
| GET | `/transactions?month=YYYY-MM[&category=id]` | Newest day first, each day by `sort_time`, joined with category, card and bill |
| POST | `/transactions` | Create; `amount_cents` is any non-zero integer, `bill_id` optional |
| PUT | `/transactions/order` | `{ date, ids }`: one whole day, top first. Moves any of them onto `date` and sets their `sort_time`s; 409 if the day has others not listed |
| PATCH | `/transactions/:id` | Partial update; a new date puts it at the top of that day |
| DELETE | `/transactions/:id` | 204 |
| GET | `/budgets/:month` | Budget lines: plan + actuals per category, `in_plan`, and the category's `bills` with `paid_cents` |
| PUT | `/budgets/:month` | `{ lines: [{ category_id, planned_cents }] }` upserts amounts |
| POST | `/budgets/:month/categories` | `{ category_ids }` adds them to the plan at 0 |
| DELETE | `/budgets/:month/categories/:id` | Takes one off the plan |
| POST | `/budgets/:month/copy-from/:from` | Copies another month's plan without overwriting |
| GET | `/carryover/:month` | `{ carryover_cents }` |
| GET | `/reports/trend?from&to` | `{ months, rows, planned }` |
| GET | `/reports/cards?month` | Spending per card and category |
| GET | `/reports/card-activity?month` | Spending per day, card, category and bill (3 months) |

Endpoints that change the plan answer with the month's new budget lines, so the
client doesn't need to fetch again.

## Client

- **Pages** (`src/App.tsx`): Overview `/`, Budget `/budget`, Transactions
  `/transactions`, Trends `/trends`, Categories `/categories` (which also
  manages bills and cards). Any other path redirects to `/`.
- **State in the URL**: `?month=YYYY-MM` (left out for the current month) and
  `?group=card`. Links between pages keep both. Transactions also reads
  `?category=id` as its category filter; the section links leave it behind.
- **Budget → Transactions**: a category's name on the Budget page links to
  that month's transactions filtered to the category.
- **Data**: every query and mutation is in `src/hooks/useBudgetData.ts`. Each
  write invalidates every query it can affect (for example, saving a transaction
  refreshes transactions, budget, carry-over, reports, categories, cards and
  bills).
- **The add/edit transaction sheet** belongs to `AppLayout`. Any page opens it
  through `useOpenTransactionSheet`. The Refund / Negative toggle (or typing
  `-`) makes the amount negative.
- **Deletes** happen right away, with an Undo in the toast
  (`useDeleteWithUndo`); removing a category from a plan works the same way.
- **Transactions list**: grouped under a header per day, newest first, on every
  screen size. Phones show a list of rows; desktop shows a table (payee,
  category, card, note, amount) with each day's header spanning it. Day headers
  stick below the app header while their day scrolls past; the desktop table
  has no horizontal scroll (that would stop them sticking), so columns wrap.
- **Moving transactions**: each row has a grip. Dragging it (mouse or touch;
  the page scrolls near the edges) reorders within the day, or drops onto
  another day shown and takes that day's date. With the grip focused, the up and
  down arrow keys move one place at a time, crossing into the next day at its
  ends. Only days shown with transactions can take one. This works while a
  filter or search is on too: a dropped row goes right after the shown row above
  it in the whole day (or to the day's top if dropped first), and the hidden
  rows keep their order. The list updates right away; a failed save refetches
  it.
- **Phones** (below 768px): a bottom tab bar with a "+" button (the first three
  sections are tabs; the rest are under More), dialogs become bottom sheets,
  transactions swipe left to delete, and swiping sideways changes month.
  Safe-area padding keeps content clear of the notch and home indicator.
- **Theme**: System, Light or Dark, saved locally and applied before first
  paint. Colours are CSS variables in `src/index.css`. Over budget and
  shortfalls use `--over` (`#ed5454`). Category colours are lightened in dark
  mode with `--cat-tint`.
- **Offline**: the service worker precaches the app, and API GETs are
  network-first with a cached fallback (30 days, auth routes excluded). The app
  opens read-only with the last data it saw. Changes need a connection.

## Auth and access

- Sign-in is with Google through better-auth. Sessions last 30 days.
- Only emails on `ALLOWED_EMAILS` can sign in: account creation is refused for
  anyone else, and every API request is checked again.
- Everyone allowed shares one budget. Rows have no per-user ownership.

## Environments and operations

- **Env vars** (`server/.env`, see `.env.example`): `DATABASE_URL` (Neon pooled;
  unset means local Postgres), `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`,
  `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ALLOWED_EMAILS`.
- **Migrations**: `npm run migrate --prefix server` applies each
  `server/migrations/*.sql` not yet applied, in name order, one transaction per
  file. Migrations are append-only: never edit one that has already run; add the
  next number. Run them against Neon before deploying code that needs them.
- **Deploy**: Vercel builds the client (`tsc -b && vite build`) and serves
  `api/index.js` as the function.
- **Checks**: `npm run build`, `npm run lint` and `npm test`.

## Rules

Decisions the code depends on. Changing one is the owner's call, so raise it
before building a change that breaks it.

1. **Money is integer cents** end to end; never floats. Only `src/lib/money.ts`
   formats or parses it.
2. **Dates and months are strings** (`YYYY-MM-DD`, `YYYY-MM`), never JS Dates
   crossing module or API boundaries.
3. **Direction comes from the category's kind.** A transaction's sign only
   says whether it runs with that direction or against it (a refund). Amounts
   are never zero.
4. **Plans are opt-in per month**: a `budgets` row (even at 0) is what puts a
   category on a month's plan.
5. **Carry-over comes from actual transactions**, never from plans.
6. **Spending counts when it happens**; credit cards only move when cash leaves.
7. **Categories, bills and cards with history are archived, not deleted.**
8. **One shared budget** for everyone on the allowlist. No per-user data.
9. **The server is the authority on validation**; the client copies of the
   checks are only there for quick feedback and must match it.
10. **Raw parameterised SQL**, no ORM. The schema changes only through new,
    append-only migration files.
11. **Pure logic lives in `src/lib/`** with Vitest tests. Pages and components
    use it rather than redoing the calculations.
