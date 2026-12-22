# Contributing

## Workflow

1. Branch from `main` (`feature/…`, `fix/…`, `docs/…`).
2. Make the change, with tests for new logic in `lib/`.
3. Before opening a pull request, run:
   ```bash
   npm run lint && npm run typecheck && npm test && npm run build
   ```
4. Open a pull request. CI runs the same checks plus `npm audit`.

## Conventions

- **Server actions** live in `lib/*-actions.ts` (`"use server"`; export only async functions). Validate every input with Zod and scope every query by the signed-in `userId`.
- **Validation** shared with the browser goes in `lib/schemas.ts`.
- **User-facing errors** never include internal details: call `reportError()` and show `genericErrorMessage(ref)`.
- **UI** uses the primitives in `app/components/ui.tsx` (`Button`, `inputClass`, `Card`, `Alert`, …).
- **Accessibility**: label every control, link errors with `aria-describedby`, keep keyboard access, and don't remove focus outlines.
- **Database**: change `prisma/schema.prisma`, then `npm run db:migrate -- --name <change>` against a dev branch. Commit the migration.
- **Next.js 16** differs from older versions; check `node_modules/next/dist/docs/` before using an API.
