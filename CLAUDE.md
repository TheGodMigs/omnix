# CLAUDE.md — Working on OMNIX

Read PRODUCT.md, ARCHITECTURE.md, ROADMAP.md and DESIGN_SYSTEM.md before making structural changes. This file is the short list of rules that apply to every change.

## Stack

Next.js (App Router) · TypeScript strict · Tailwind CSS v4 · Supabase (Auth, Postgres + RLS, Storage) · Stripe Billing · Vercel · pnpm.

## Commands (once scaffolded in M1)

```
pnpm dev                 # local app
pnpm typecheck           # tsc --noEmit
pnpm lint                # eslint
pnpm test                # vitest
pnpm test:e2e            # playwright (builds and serves production on :3100; needs db:start)
pnpm check               # typecheck + lint + format + unit tests
pnpm db:start            # local Supabase (Docker): Postgres, Auth, Mailpit on :54324
pnpm env:local           # write .env.local from the running local stack
pnpm db:reset            # re-apply migrations + seed
pnpm db:test             # pgTAP RLS tests
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

## Non-negotiable rules

1. **No simulated functionality.** Never ship mocked data, fake AI output, fake stats or buttons that do nothing in production code paths. Test doubles live only in test files and the test-only AI adapter, which must be impossible to select in production.
2. **RLS on every table.** Every migration that adds a table enables RLS, adds policies, and adds pgTAP tests proving another user cannot read or write the rows.
3. **Entitlements are server-side.** Any action that costs money or is plan-limited calls `requireEntitlement` / `consumeCredits` on the server. Client gating is cosmetic.
4. **Secrets stay on the server.** Only `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` may be public. Files touching service-role, Stripe secret or AI keys start with `import 'server-only'`. Never commit `.env*` (except `.env.example` with names only).
5. **Validate at every boundary** with zod: Server Actions, route handlers, webhook payloads, AI structured output, JSON read from `projects.data`.
6. **Authorize with `supabase.auth.getUser()`** on the server, never with unverified cookie session data.
7. **Local-first files.** Tool engines process files in the browser (Web Workers). Do not add server upload paths for tools without an approved design change. Never log file names or contents.
8. **Migrations are append-only.** Never edit an applied migration; add a new one.
9. **Pricing and limits come from the `plans` table**, never hard-coded in components.
10. **Design tokens only.** No raw colours, ad-hoc shadows, gradients or arbitrary spacing in components. Follow DESIGN_SYSTEM.md.

## Conventions

- Modules live in `src/modules/<name>` and expose a public `index.ts`; don't import another module's internals.
- Server Components by default; add `'use client'` only where needed.
- Errors: throw typed errors from `lib/errors.ts`; route handlers map them to status codes; users see a friendly message, Sentry gets the details (scrubbed).
- Naming: files `kebab-case.ts`, components `PascalCase`, DB `snake_case`.
- Accessibility: every new component has keyboard support, visible focus and an axe test.

## Definition of done

- Typecheck, lint, unit, DB and E2E tests pass locally and in CI.
- New behaviour has tests (unit for logic, pgTAP for policies, E2E for user flows).
- Works in dark and light mode, at 375 px and 1440 px widths, keyboard-only.
- No new public env vars or service-role usage without noting it in ARCHITECTURE.md.
- Docs updated when architecture, schema or limits change.

## Scope discipline

Build only the current ROADMAP milestone. Ideas for later modules go into ROADMAP.md, not into code.
