# Database migrations

The schema is now managed with **Prisma Migrate** instead of `prisma db push`.

| Migration | What it does |
|---|---|
| `0_init` | Baseline: the schema as it existed before Phase 1 (already in your database). |
| `20261213000000_phase1_security` | Adds `UserSettings` (session revocation, AI consent) and `RateLimit` tables; clears any stored job links that are not `http(s)`. Existing tables gain no columns. |

## Applying to an existing database (one time)

Your database was created with `db push`, so first mark the baseline as already applied, then deploy the rest.
Try this on a Neon **dev branch** before production.

```bash
npx prisma migrate resolve --applied 0_init
npx prisma migrate deploy
```

## What works before the migration is applied

The app keeps running; the new features stay off and log a warning:

- **Rate limiting** lets requests through (logs "Rate limiting unavailable; failing open").
- **AI drafting** shows "temporarily unavailable", because consent can't be recorded.
- **Sign out everywhere** and the **AI consent** toggle in Settings show "not available yet".

Everything else (security headers, link validation, form fixes, delete confirmation, data export, account and resume deletion) works without the migration.

## Day-to-day

- Change `prisma/schema.prisma`, then run `npx prisma migrate dev --name <change>` against a dev branch.
- In CI/CD, run `npx prisma migrate deploy`.
- Don't use `prisma db push` on shared databases; it keeps no history and can drop data.
