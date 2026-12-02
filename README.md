# Budget

Personal budgeting app: plan a monthly amount per category, log income and expenses, and see where the money went. Built with React 19 + Vite + Tailwind v4 + shadcn/ui on the front, Express 5 + raw SQL (`pg`) on the back, better-auth with Google sign-in, deployed on Vercel. It installs on a phone as a full-screen app (PWA), and follows the device's light or dark setting.

## Run locally

```sh
npm install && npm install --prefix server
cp server/.env.example server/.env        # fill in the Google OAuth + Better Auth values
npm run migrate --prefix server           # creates the "budget" schema in the local Postgres
npm run dev --prefix server               # API on :5001
npm run dev                               # app on :5173 (proxies /api to :5001)
```

Leave `DATABASE_URL` unset to use the local Postgres (`javierq@localhost/postgres`). The Google OAuth client needs `http://localhost:5173/api/auth/callback/google` as an authorized redirect URI.

## Commands

| | |
| --- | --- |
| `npm run build` | Type-check and build, including the service worker |
| `npm run lint` | ESLint |
| `npm test` | Vitest: the pure logic in `src/lib/` (money, totals, schedule, statements, cards, colour) |
| `npm run migrate --prefix server` | Apply `server/migrations/*.sql` not yet applied (tracked in `budget.schema_migrations`) |

## How it works

See [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md): the data model, domain rules, API, client and the rules changes must respect. It's the source of truth; keep it current with every change.

## Deploy (Vercel)

1. Run the migrations against Neon: `DATABASE_URL=<neon pooled url> npm run migrate --prefix server`.
2. Create a new Vercel project for this folder. Environment variables: `DATABASE_URL` (Neon pooled connection string), `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ALLOWED_EMAILS`, plus `BETTER_AUTH_SECRET` (`openssl rand -base64 32`) and `BETTER_AUTH_URL` (the deployment's URL).
3. Add `https://<deployment>/api/auth/callback/google` to the Google OAuth client's redirect URIs.
4. On the phone, open the site in Safari → Share → Add to Home Screen.
