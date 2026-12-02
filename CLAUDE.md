# Working in this repo

`SYSTEM_DESIGN.md` is the source of truth for how this app works. Read it before
changing behaviour, data, the API, or the UI's rules.

- **Keep it current.** Any change to behaviour, the schema, an endpoint, or a
  domain rule updates `SYSTEM_DESIGN.md` in the same commit. If the code and the
  doc disagree, say so and fix the one that's wrong.
- **Conflicts come to the owner first.** If a request would break something in
  the doc (especially its "Rules" section) or change how an existing feature
  works, stop before building it. Say what conflicts and the options, and let
  the owner decide. Don't quietly pick one.
- The README covers setup, commands and deploy only; how the app works lives in
  `SYSTEM_DESIGN.md`.

Checks before finishing: `npx tsc -b`, `npm run lint`, `npm test`. Schema
changes go in a new `server/migrations/NNN_*.sql`; never edit one that has
already run.
