# Budget

Personal budgeting app: plan a monthly amount per category, log income and expenses, and see where the money went. Same stack as `../job-tracker`: React 19 + Vite + Tailwind v4 + shadcn/ui on the front, Express 5 + raw SQL (`pg`) on the back, better-auth with Google sign-in, deployed on Vercel. It installs on a phone as a full-screen app (PWA), and follows the device's light or dark setting.

## Run locally

```sh
npm install && npm install --prefix server
cp server/.env.example server/.env        # fill in the Google OAuth + Better Auth values
npm run migrate --prefix server           # creates the "budget" schema in the local Postgres
npm run dev --prefix server               # API on :5001
npm run dev                               # app on :5173 (proxies /api to :5001)
```

Leave `DATABASE_URL` unset to use the local Postgres (`javierq@localhost/postgres`, like job-tracker). The Google OAuth client needs `http://localhost:5173/api/auth/callback/google` as an authorized redirect URI.

## Commands

| | |
| --- | --- |
| `npm run build` | Type-check and build, including the service worker |
| `npm run lint` | ESLint |
| `npm test` | Vitest: money parsing/formatting and month totals |
| `npm run migrate --prefix server` | Apply `server/migrations/*.sql` not yet applied (tracked in `budget.schema_migrations`) |

## How it's put together

- **Money is integer cents** everywhere: database `integer` columns, API, and client. `src/lib/money.ts` is the only place it turns into text, and it parses what people type as text, not floats.
- **Database**: schema `budget` in the same database as job-tracker's `jobs`, so one Neon project and one connection string. Three tables: `categories` (income or expense), `transactions` (always positive; the category's kind says in or out), `budgets` (planned amount per category per month). The better-auth tables are shared with job-tracker.
- **Bills and paydays**: a spending category with a `due_day` (1–31) is a bill, due that day each month (the last day in shorter months); set it in the Budget page's "Due day" column. An income category with a `pay_date` is paid every 14 days, counted forward and back from that date, and `paycheck_cents` is what each paycheck brings; with no plan typed in, a month expects paycheck × its paydays. The **Paycheck plan** card (Overview and Budget) cuts the month at each payday: bills sit in the period they're due in, spending with no due day is shared out by days, and what's left rolls into the next period, so each paycheck shows as covered or short. The logic is in `src/lib/schedule.ts`.
- **Carry-over**: each month starts with what every earlier month left behind: all income minus all spending before it (`GET /api/carryover/:month`). A surplus adds to what there is to plan and to what's left over; a deficit comes off both, and keeps carrying until income covers it. It's from actual transactions, not plans.
- **Credit cards**: `budget.cards`, managed in the Categories page's Credit cards section. A transaction's `card_id` is optional (none means cash or debit). A card with transactions is archived instead of deleted. "By card" on the Budget page and the Overview's cash flow groups the month's spending by card (`GET /api/reports/cards?month=`); the choice is in the URL as `?group=card`.
- **API** (`server/routes/`): `categories` (`PUT categories/order` saves a drag-and-drop order), `transactions?month=YYYY-MM`, `budgets/:month` (plan and actuals per category in one query; `PUT` to set amounts; `POST …/copy-from/:month`), `reports/trend`. Everything under `/api` needs a signed-in user on `ALLOWED_EMAILS`. Everyone on the list shares one budget.
- **Client**: React Query hooks in `src/hooks/useBudgetData.ts`. The month being viewed is in the URL (`?month=`). The cash-flow chart is built from the month's budget lines (`src/lib/totals.ts`).
- **Phones**: below 768px the sidebar becomes a bottom tab bar with a "+" button, dialogs become bottom sheets (vaul), transactions are a day-grouped list (tap to edit, swipe left to delete, with Undo), and swiping sideways on a page changes month. Safe-area padding keeps content clear of the notch and home indicator.
- **Theme**: System / Light / Dark (sidebar on desktop, More on phones). Colors are CSS variables in `src/index.css`; category colors get lightened in dark mode via `--cat-tint`.
- **Offline**: the service worker precaches the app and keeps the last answer to each data request, so the app opens with the last-seen data without a connection. Changes need a connection.

## Deploy (Vercel)

1. Run the migrations against Neon: `DATABASE_URL=<neon pooled url> npm run migrate --prefix server`.
2. Create a new Vercel project for this folder. Environment variables: `DATABASE_URL` (same as job-tracker), `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ALLOWED_EMAILS`, plus a new `BETTER_AUTH_SECRET` (`openssl rand -base64 32`) and `BETTER_AUTH_URL` (the deployment's URL).
3. Add `https://<deployment>/api/auth/callback/google` to the Google OAuth client's redirect URIs.
4. On the phone, open the site in Safari → Share → Add to Home Screen.
