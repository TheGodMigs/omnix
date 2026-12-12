# OMNIX — Architecture

> Status: **Draft for founder approval** · Last updated 2026-12-11

## 1. Overview

```
 Browser ─────────────────────────────────────────────────────────────┐
  • Next.js React UI (RSC + client islands)                           │
  • Local tool engines (pdf-lib, canvas, WebCodecs, Web Workers)      │  files never leave
  • Supabase JS (anon key) → RLS-protected reads/writes               │  the device
 ─────────────┬───────────────────────────────────────────────────────┘
              │ HTTPS (cookies: Supabase session)
 Vercel ──────▼───────────────────────────────────────────────────────┐
  Next.js App Router                                                  │
  • proxy/middleware: session refresh, auth gate for /app/**          │
  • Server Components & Server Actions (validated with zod)           │
  • Route handlers: /api/ai/*, /api/stripe/webhook, /api/billing/*    │
  • server-only modules: entitlements, ai, stripe, supabase-admin     │
 ─────┬───────────────────┬─────────────────────┬─────────────────────┘
      │                   │                     │
 Supabase              Stripe               AI providers
  • Auth                • Checkout           • Anthropic (default, F-4)
  • Postgres + RLS      • Customer Portal    • OpenAI / others via adapter
  • Storage (avatars,   • Webhooks ─────────► /api/stripe/webhook
    explicit exports)   • Stripe Tax (F-8)
 Upstash Redis (rate limiting) · Resend (transactional email) · Sentry (errors)
```

### Key decisions

| Decision        | Choice                                                                                                                                                                                   | Why                                         |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Repo shape      | Single Next.js app, modular folders; split into a monorepo only when a second deployable appears                                                                                         | Less tooling overhead at this stage         |
| Rendering       | App Router, Server Components by default, client components only where interactive                                                                                                       | Smaller bundles, secrets stay on the server |
| Data access     | Supabase JS with the **user's session** for nearly everything (RLS enforced); service-role client only in billing (webhook, checkout sync), AI credit metering and account deletion code | Least privilege                             |
| Mutations       | Server Actions for forms; Route Handlers for streaming AI, webhooks and anything called by third parties                                                                                 | Built-in origin checks; streaming support   |
| Validation      | `zod` schemas shared between client and server; server always re-validates                                                                                                               | One source of truth                         |
| UI primitives   | Native elements first (`<dialog>`, radio inputs); Radix primitives only where needed and only if CSP-safe (no nonce-less injected `<style>` tags)                                        | Accessible behaviour without a generic look |
| Package manager | pnpm                                                                                                                                                                                     | Fast, strict                                |
| Language        | TypeScript `strict`, `noUncheckedIndexedAccess`                                                                                                                                          | Correctness                                 |

## 2. Directory structure

```
omnix/
├─ src/
│  ├─ app/
│  │  ├─ (marketing)/          # landing, pricing, legal, public tool pages
│  │  ├─ (auth)/               # sign-in, sign-up, reset, callback
│  │  ├─ app/                  # authenticated product shell
│  │  │  ├─ dashboard/
│  │  │  ├─ tools/[slug]/
│  │  │  ├─ projects/[id]/
│  │  │  ├─ planner/[projectId]/
│  │  │  ├─ activity/
│  │  │  └─ settings/{profile,security,billing,data}/
│  │  └─ api/{ai,stripe,billing,health}/
│  ├─ modules/                 # domain modules — each owns its UI, server code, schemas, tests
│  │  ├─ tools/                # registry.ts, engines/, components/
│  │  ├─ projects/
│  │  ├─ planner/
│  │  ├─ search/
│  │  ├─ activity/
│  │  ├─ favorites/
│  │  ├─ billing/
│  │  └─ account/
│  ├─ lib/
│  │  ├─ supabase/{server,browser,admin}.ts   # admin.ts imports 'server-only'
│  │  ├─ entitlements/         # getEntitlements, requireEntitlement, consumeCredits
│  │  ├─ ai/                   # provider interface + adapters, prompt registry
│  │  ├─ stripe/
│  │  ├─ rate-limit/
│  │  ├─ env.ts                # zod-validated env, split server/client
│  │  └─ errors.ts
│  ├─ components/ui/           # design-system primitives
│  └─ styles/tokens.css        # design tokens (Tailwind v4 @theme)
├─ supabase/
│  ├─ migrations/              # SQL, append-only
│  ├─ tests/                   # pgTAP RLS tests
│  └─ seed.sql                 # plans + local test data
├─ tests/e2e/                  # Playwright
└─ docs: PRODUCT.md ARCHITECTURE.md ROADMAP.md DESIGN_SYSTEM.md CLAUDE.md
```

A module may import from `lib/` and `components/`, never from another module's internals. Cross-module use goes through the module's `index.ts`.

## 3. Module design

### 3.1 Tool registry (OMNIX Tools)

Tools are defined in code, not in the database, so they are versioned and type-checked:

```ts
type ToolDefinition = {
  slug: string; // 'pdf-merge'
  name: string;
  description: string;
  keywords: string[];
  category: 'documents' | 'images' | 'business' | 'developer' | 'text' | 'security';
  processing: 'local' | 'server' | 'ai'; // shown to users as a privacy badge
  minPlan: PlanId; // checked on the server for server/ai tools
  limits?: Partial<Record<PlanId, { batchFiles?: number }>>;
  load: () => Promise<{ default: React.ComponentType }>; // code-split
};
```

Heavy engines (PDF, image) run in Web Workers so the UI stays responsive. Batch limits for local tools are enforced in the UI only, since they cost us nothing and cannot be enforced against a determined user anyway. Anything that costs money (AI, storage) is enforced on the server.

**As built (M3).** `src/modules/tools/registry.ts` holds the metadata only (safe on server and client); `tool-component.tsx` maps each slug to a code-split UI instead of a `load` field. Pure engines live in `engines/` and are unit-tested; workers in `workers/` wrap them with a small id-based message protocol (`client.ts`) and are started when the tool mounts, so a tool keeps working offline once its page has loaded. Tools are public at `/tools/[slug]` (F-6) and in the workspace at `/app/tools/[slug]`; signed-in visitors to a public tool page are redirected to the workspace one, which adds favorites and activity. Activity is recorded once per page view through `recordToolUse` (tool slug only) and is best effort: a failed write never breaks the tool. Plan resolution is `src/lib/entitlements` `getPlanFor`, which returns Free for everyone until M6. The Playwright suite proves the privacy claim for every file tool: it goes offline before choosing files, runs the tool, and asserts that no request left the origin or carried the test file's marker bytes.

### 3.2 Entitlements (server-side)

```ts
getEntitlements(userId): Promise<{ plan: PlanId; status; limits: PlanLimits; creditsRemaining: number; periodEnd }>
requireEntitlement(userId, feature): throws EntitlementError
consumeCredits(userId, amount, ref): atomic, via Postgres function
```

- Source of truth is the `subscriptions` row written only by the Stripe webhook, joined to `plans.limits`.
- Plan is `free` unless status ∈ {`active`, `trialing`} (or `past_due` inside the grace window, F-9).
- Every Server Action or route that creates a project, calls AI or exports a Pro format calls `requireEntitlement` first. UI gating is cosmetic only.

### 3.3 AI layer (OMNIX AI)

```ts
interface AIProvider {
  id: 'anthropic' | 'openai' | string;
  stream(req: {
    model: string;
    system: string;
    messages: Msg[];
    maxTokens: number;
    schema?: ZodSchema;
  }): AsyncIterable<
    { type: 'text'; text: string } | { type: 'usage'; input: number; output: number }
  >;
}
```

- Adapters in `lib/ai/providers/*`; chosen per feature via config (`AI_FEATURE_ROUTING`), so a model can be swapped without code changes.
- Prompts are versioned files in `modules/planner/prompts/` with tests asserting their structure.
- Request flow: auth → zod validate → rate limit → `requireEntitlement` → **reserve** estimated credits → stream → **settle** actual usage in `ai_usage` → release the unused reservation. A failed call refunds the reservation.
- Hard per-request `maxTokens`; per-user daily ceiling as abuse protection on top of monthly allowance.
- User input is wrapped as data in prompts; model output is rendered as sanitized Markdown (no raw HTML).
- Provider API keys exist only in server env vars; zero-retention / no-training settings enabled where the provider offers them.

**As built in M7.** `lib/ai/types.ts` (interface above, without `schema`; adds `effort` and an abort `signal`), `lib/ai/providers/anthropic.ts` (`@anthropic-ai/sdk`, streaming, `stop_reason: "refusal"` → `AIProviderError('refused')`; Haiku has no server-side refusal fallback, so a refusal is refunded and shown as such) and `lib/ai/providers/fake.ts` (test only). `AI_FEATURE_ROUTING['planner.section']` = Anthropic `claude-haiku-5-5`, `maxTokens` 8,000, effort `medium` (founder decision 2026-12-12). The fake adapter is selected only when `OMNIX_AI_FAKE=1` **and** the app is not on Vercel **and** the Supabase URL is localhost/127.0.0.1, so it cannot run in production; it labels its own output as test text.

`lib/ai/metering.ts` `runMetered`: reserve the worst case (estimated input + full `maxTokens` output) → stream → `commit` (save the section) → settle actual usage (capped at the reservation). Provider failure, refusal, empty output or a failed save → refund in full and nothing is saved. A cancelled request (the visitor stops or leaves) is charged for the estimated tokens it produced and not saved. The ledger is the database functions below, called with the **service-role client** (users cannot write `ai_usage` or `credit_ledger`).

Planner HTTP: `POST /api/ai/planner` (`{projectId, section}`; same-origin check, `getUser`, zod, rate limit `aiGenerateByUser` 60/h, `requireEntitlement('ai.generate')`, then `runMetered`) answers with NDJSON events `text` / `done` / `error` (`modules/planner/stream-protocol.ts`, validated on both sides). `GET /api/planner/[id]/export?format=markdown|pdf|docx` renders on the server (pdf-lib, docx); PDF and DOCX need `requireEntitlement('export.pdf'|'export.docx')` (`plans.limits.exports`). Prompts: `modules/planner/prompts/section-v1.ts` (`planner.section@1`); founder answers and other sections go in escaped XML tags as data; the system prompt forbids invented statistics and asks for assumptions to be labelled. Sections record `generated_by` (`ai:<provider>/<model>@<prompt version>` or `user`).

### 3.4 Billing

- `POST /api/billing/checkout` → creates or reuses a Stripe Customer (metadata `user_id`), creates a Checkout Session for the plan's `stripe_price_id`.
- `POST /api/billing/portal` → Customer Portal session.
- `POST /api/stripe/webhook` → verify signature → insert into `stripe_events` (idempotency; duplicate ids are ignored) → handle `checkout.session.completed`, `customer.subscription.created|updated|deleted`, `invoice.paid`, `invoice.payment_failed` → upsert `subscriptions` with the service-role client. The handler always re-fetches the subscription from Stripe instead of trusting event ordering.
- Credits reset each billing period (paid) or calendar month (free) via the period boundary stored on `subscriptions`; no cron required in Phase 1.

As built in M6 (`20261212000100_billing.sql`, `src/modules/billing`):

- Checkout and the portal are **Server Actions** (`startCheckout`, `openBillingPortal` in `modules/billing/actions.ts`), not `/api/billing/*` routes: same server-side checks, plus Next's built-in origin protection. Someone already paying who clicks an upgrade button is sent to the portal, so nobody holds two subscriptions.
- Prices are found by **lookup key** (`omnix_plus_monthly`, `omnix_pro_monthly`), not by `plans.stripe_price_id`, so sandbox and live accounts need no per-environment ids. Checkout refuses if the Stripe price's amount differs from `plans.price_cents`. `pnpm stripe:setup` (`scripts/stripe-setup.mjs`, via the Stripe CLI login) creates the products and prices from the `plans` table, sets the tax code (`txcd_10103001`, SaaS business use, needed by Stripe Managed Payments) and configures the Customer Portal (prorated plan changes, cancel at period end, card update, invoices).
- Sync logic is pure and unit-tested (`subscription-sync.ts`): an event is mapped to its subscription id, the subscription is **re-fetched** from Stripe, and the row is upserted. `stripe_events.processed_at` is set only after success, so a failed attempt is retried by Stripe and a duplicate of a finished one is skipped. The user comes from `billing_customers` (written when OMNIX creates the customer), with `subscription.metadata.user_id` as a fallback. The checkout return page also syncs the session's subscription at once (only for the session's own user), so the plan changes before the webhook arrives.
- `user_plan_id(uid)` now reads `subscriptions`: `active`/`trialing` grant the plan; `past_due` keeps it for 7 days after the unpaid period started (F-9), then the user is on Free. Signed-in callers can only resolve their own plan. All limit triggers and `getPlanFor` use it, so the app and the database agree. On a downgrade nothing is deleted: saved work stays, and only new projects or favorites over the limit are refused.
- `requireEntitlement(userId, 'projects.create')` (`lib/entitlements`) runs before every project insert; the database trigger remains the backstop.
- Service role: `lib/supabase/admin.ts`, used only by billing code (`modules/billing/stripe-server.ts`) to write `billing_customers`, `subscriptions` and `stripe_events`. Server env (`lib/server-env.ts`): `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`. Without all three, billing is off: the billing page says paid plans aren't available and shows no upgrade buttons, and the webhook answers 503.
- Tests: pgTAP (`06_billing.test.sql`), unit tests with fakes for ordering, duplicates and retries, E2E with subscription rows written as the webhook would, and `pnpm test:stripe` (`tests/stripe`), which runs real subscriptions in a Stripe sandbox (upgrade, plan changes, duplicate and out-of-order delivery through the signed webhook route, cancellation, and a failed renewal on a test clock). It needs a test key in `.env.local` and is not run in CI.

### 3.5 Universal search

- Client: in-memory index of the tool registry + static routes (Fuse-style fuzzy match, no network).
- Server: `search_user_content(q text)` SQL function (`security invoker`, so RLS applies) over a generated `tsvector` on projects. Results are merged and ranked client-side.
- **As built (M4):** `src/modules/search` — `search.ts` scores tokens (title prefix > word start > substring > keyword > compact fuzzy match from a word start; every token must match), no dependency. `command-palette.tsx` is a native `<dialog>` with the ARIA combobox/listbox pattern, opened by ⌘K / Ctrl+K or the top-bar button; it lists tools, pages and actions (theme, sign out). `search_user_content` (M5) adds the user's projects as a "Projects" group, queried on the server 150 ms after typing pauses (two or more characters).

## 4. Database schema (Phase 1)

All tables live in `public`, have RLS **enabled** (not forced: `security definer` triggers run as the table owner), and use `uuid` keys with `timestamptz` timestamps. `(select auth.uid())` is used in policies for planner caching.

```sql
-- Plans: configurable pricing & limits. Public read, write via service role / dashboard only.
create table plans (
  id text primary key check (id in ('free','plus','pro')),   -- extendable
  name text not null,
  price_cents int not null check (price_cents >= 0),
  currency text not null default 'usd',
  stripe_price_id text unique,                -- null for free
  limits jsonb not null,                      -- {projects, monthly_credits, history_days, favorites, batch_files, exports[]}
  sort_order int not null default 0,
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  avatar_path text,
  theme text not null default 'system' check (theme in ('system','light','dark')),
  onboarding jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- trigger: on auth.users insert → insert profiles row

create table billing_customers (
  user_id uuid primary key references auth.users on delete cascade,
  stripe_customer_id text not null unique
);

create table subscriptions (
  id text primary key,                        -- Stripe subscription id
  user_id uuid not null references auth.users on delete cascade,
  plan_id text not null references plans,
  status text not null,                       -- mirrors Stripe status
  current_period_start timestamptz not null,
  current_period_end timestamptz not null,
  cancel_at_period_end boolean not null default false,
  updated_at timestamptz not null default now()
);
create index on subscriptions (user_id);

create table stripe_events (
  id text primary key, type text not null, received_at timestamptz not null default now()
);

create table projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade,
  workspace_id uuid,                          -- reserved for OMNIX Workspace (teams), null in Phase 1
  type text not null check (type in ('business_plan','invoice')),
  title text not null check (char_length(title) between 1 and 200),
  data jsonb not null default '{}',           -- validated by zod per type + schema_version
  schema_version int not null default 1,
  search tsvector generated always as (to_tsvector('simple', coalesce(title,''))) stored,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint data_size check (pg_column_size(data) < 1048576)
);
create index on projects (owner_id, updated_at desc);
create index on projects using gin (search);

create table plan_sections (                  -- AI planner sections, one row per section
  project_id uuid not null references projects on delete cascade,
  section_key text not null,
  content text not null default '',
  locked boolean not null default false,
  generated_by text,                          -- 'ai:<provider>/<model>@<prompt_version>' or 'user'
  updated_at timestamptz not null default now(),
  primary key (project_id, section_key)
);

create table favorites (
  user_id uuid not null references auth.users on delete cascade,
  item_type text not null check (item_type in ('tool','project')),
  item_id text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, item_type, item_id)
);

create table activity_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  kind text not null,                         -- 'tool.used','project.created','planner.section_generated',…
  subject_type text, subject_id text,
  meta jsonb not null default '{}' check (pg_column_size(meta) < 4096),
  created_at timestamptz not null default now()
);
create index on activity_events (user_id, created_at desc);
```

As built in M3 (`20261211000200_favorites_and_activity.sql`), the checks are narrower and widen as features ship: `favorites.item_type` allows only `'tool'` and `activity_events.kind` only `'tool.used'`; ids must be slugs; `user_id` defaults to `auth.uid()`; users cannot set `activity_events.created_at` (column grants) or edit events. The favorites plan limit is enforced by a `before insert` trigger using `plan_limit()` and `user_plan_id()` (the latter returns `'free'` until M6 replaces it). History retention by plan (`history_days`) is enforced since M4 (`20261211000300_activity_retention.sql`): the select policy hides events older than `history_cutoff(uid)`, and `purge_expired_activity()` (security definer, not callable by clients) deletes them nightly via `pg_cron` at 03:17 UTC. The `pg_cron` extension must be enabled on hosted projects (Supabase allows it).

Projects as built in M5 (`20261211000400_projects.sql`): `type` allows only `'invoice'` until the planner adds `'business_plan'` (M7); `workspace_id` is not created yet (it arrives with Workspace). Titles are trimmed, 1–200 characters; `data` must be a JSON object under 1 MB and is validated by zod per type on every read and write (`invoiceDraftSchema` tolerates unfinished drafts). Users can insert only `type, title, data, schema_version` and update only `title, data, schema_version, archived_at`; `owner_id` defaults to `auth.uid()` and `updated_at` is set by a trigger (`clock_timestamp()`). Autosave sends the `updated_at` it last saw and updates with `where updated_at = expected`: no row updated means the project changed elsewhere, and the editor stops with a conflict message instead of overwriting. The plan limit is a `before insert` trigger (`enforce_projects_limit`, advisory-locked per user) using `plans.limits.projects`; `null` means unlimited with an abuse cap of 1,000; archived projects count until deleted. `search_user_content(q, max_results)` is `security invoker` (RLS applies), matches title words as prefixes and skips archived projects. Activity gains `project.created` and `project.edited` (at most one "edited" entry per project per 30 minutes); titles are never copied into history but looked up when it is read, so renamed projects show their new name and deleted ones read "a project that has since been deleted".

```sql

create table credit_ledger (                  -- foundation for OMX Credits
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  delta int not null,                         -- +grant / -spend / +refund
  reason text not null check (reason in ('monthly_grant','ai_reserve','ai_settle','ai_refund','purchase','adjustment')),
  ref text,                                   -- ai_usage id, stripe id, …
  period_start timestamptz not null,
  created_at timestamptz not null default now()
);
create index on credit_ledger (user_id, period_start);

create table ai_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  feature text not null, provider text not null, model text not null,
  input_tokens int, output_tokens int, cost_microusd bigint, credits int,
  status text not null check (status in ('reserved','succeeded','failed')),
  created_at timestamptz not null default now()
);
```

Credits as built in M7 (`20261212000200_planner_and_credits.sql`). Monthly grants are implicit rather than ledger rows: `remaining = plans.monthly_credits + sum(credit_ledger.delta for the current period)`, where the period is the paid subscription's current billing period, otherwise the calendar month (UTC). `ai_usage` adds `reserved_credits`, `period_start` and `settled_at`. Functions (all `security definer`, `search_path=''`):

- `ai_allowance(uid)` → plan, allowance, used, remaining, period; callable by the signed-in user for themselves (and the service role).
- `ai_reserve(uid, feature, provider, model, credits, daily_cap)` → usage id; advisory-locked per user, so two simultaneous requests cannot both spend the last credits. Raises with hint `ai_credits` (allowance) or `ai_daily_cap` (300 credits per rolling 24 h). Reservations open for more than 10 minutes are refunded first.
- `ai_settle(usage_id, tokens…, cost, credits)` → credits charged, or null if already settled (exactly once).
- `ai_fail(usage_id)` → refunds the reservation once.
- Reserve, settle and fail are service-role only.

`plan_sections` (project_id, section_key) holds each section's Markdown (≤ 30,000 characters), `locked` and `generated_by`; owner-only RLS; inserts only into the owner's `business_plan` projects; at most 20 sections per plan. `projects.type` now allows `'business_plan'`; its `data` holds the intake answers only.

### RLS policy summary

| Table                                           | select                    | insert                                                    | update                                           | delete              |
| ----------------------------------------------- | ------------------------- | --------------------------------------------------------- | ------------------------------------------------ | ------------------- |
| plans                                           | everyone (active rows)    | —                                                         | —                                                | —                   |
| profiles                                        | own                       | via trigger                                               | own (limited columns)                            | via auth cascade    |
| billing_customers, subscriptions, stripe_events | own (stripe_events: none) | service role                                              | service role                                     | service role        |
| projects                                        | `owner_id = auth.uid()`   | own + plan limit check (`enforce_projects_limit` trigger) | own                                              | own                 |
| plan_sections                                   | via owning project        | via owning project                                        | via owning project, `locked` respected by server | via owning project  |
| favorites                                       | own                       | own + limit check                                         | —                                                | own                 |
| activity_events                                 | own                       | own (kind allow-list via check)                           | —                                                | own (clear history) |
| credit_ledger, ai_usage                         | own                       | service role (security-definer functions)                 | —                                                | —                   |

Column-level grants stop users updating `profiles.id`, `projects.owner_id`, etc. Atomic credit spending uses a `security definer` function with `for update` locking on a per-user row and a fixed `search_path`. Every policy has a pgTAP test proving user A cannot read or write user B's rows.

### Future-proofing (not built in Phase 1)

`workspaces`, `workspace_members(role)` → projects RLS extends to `workspace_id in (my workspaces)`. `credit_purchases` → `credit_ledger.reason='purchase'`. `launches`, `marketplace_listings`, `orders`, `payouts` (Stripe Connect) as separate modules with their own schemas.

## 5. Authentication

- Supabase Auth via `@supabase/ssr` with HTTP-only cookies.
- Server code uses `supabase.auth.getUser()` (validated against Supabase), never an unverified session from cookies, for authorization decisions.
- `proxy.ts` refreshes sessions and redirects unauthenticated requests for protected paths (`/app/**`, `/reset-password`) to `/sign-in?next=…`. Marketing pages skip Supabase entirely. Layouts re-check the user (defence in depth).
- Keys: Supabase's **publishable key** (`sb_publishable_…`) replaces the legacy anon key. The secret/service-role key is used only on the server, by billing and AI credit metering (`lib/supabase/admin.ts`).
- Email + password with **required email confirmation**; passwords ≥ 10 characters with letters and digits (`supabase/config.jsonc` and zod agree). `secure_password_change` on.
- Email links (confirm, recovery, email change) go to `/auth/confirm` with a `token_hash`. The page verifies only when the person presses a button (a POST via Server Action), so mail scanners that prefetch links cannot consume the token, and the link works on a different device than sign-up.
- `next` redirects pass through `safeNextPath` (same-origin paths only).
- Sign-up and reset responses never reveal whether an email has an account.
- **Rate limiting** (`src/lib/rate-limit`): Supabase's own limits see only our server's IP, so Server Actions limit per client IP and per (hashed) email before calling Supabase. Upstash Redis when `UPSTASH_REDIS_REST_*` is set; in-memory fallback for local/tests; on Vercel the app refuses to run auth without Upstash (fails closed).
- Google OAuth (F-5) is deferred until a Google Cloud OAuth client exists; leaked-password protection needs Supabase Pro. CAPTCHA on sign-up (Turnstile) if abuse appears. MFA (TOTP) planned for Phase 2.

## 6. Security checklist

- **Secrets:** validated in `lib/env.ts`; only `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` are public. Service-role, Stripe secret, webhook secret and AI keys are server-only (`import 'server-only'`) and stored in Vercel encrypted env vars, separate for preview and production. `.env*` is git-ignored; `.env.example` lists names only.
- **Input:** zod on every Server Action, route handler and webhook payload; size limits on bodies and JSON columns.
- **Rate limiting:** Upstash sliding window on auth-adjacent routes, AI routes, checkout and search.
- **Headers:** strict CSP with nonces, HSTS, `X-Content-Type-Options`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, frame-ancestors none. The CSP is built per request in `src/proxy.ts` (`src/lib/security/csp.ts`). Cache Components / Partial Prerendering are **off**, because static shells cannot carry a per-request nonce; every page renders dynamically. Revisit if Next.js makes Cache Components mandatory (its docs say the next major release will).
- **Output:** no `dangerouslySetInnerHTML` except through a sanitizer for rendered Markdown.
- **Dependencies:** Renovate/Dependabot, `pnpm audit` in CI, lockfile committed.
- **Logging:** Sentry with PII scrubbing; never log tokens, prompts or file names.
- **Account deletion:** cancel Stripe subscription → delete storage objects → delete auth user (cascades rows) → keep only legally required invoice data at Stripe.
- **Backups:** Supabase daily backups (Pro); point-in-time recovery once revenue justifies it.

## 7. Privacy model

- Local tools: files are processed in memory in the browser; the activity log stores only the tool slug, never names or content. E2E tests verify that file tools work offline and that no request carries file data.
- Saved data is limited to what the user explicitly saves (projects, plans, profile).
- AI: business-plan inputs are sent to the selected provider; this is disclosed at the point of use and in the privacy policy.
- Analytics: cookieless, aggregate (F-11). No ad trackers.

## 8. Credits and AI cost control

- 1 credit = $0.001 of provider cost at list price (configurable `CREDIT_USD_VALUE`). Actual token usage × per-model price table (in config) → credits.
- Allowances (PRODUCT §6) translate to **maximum AI spend per user per month**: Free $0.05, Plus $0.60, Pro $2.00 at the proposed values. That keeps worst-case AI cost at ≈ 7.5% (Plus) and ≈ 10% (Pro) of the price. Founder may raise allowances (F-3).
- Per-model price tables must be verified against the provider's current pricing page at implementation time; they are config, not code.
- As built (`lib/ai/pricing.ts`, verified 2026-12-12): Haiku 5.5 $0.10 / $0.50 per million input / output tokens (prompts up to 100K tokens; $0.50 / $2.50 above). Credits = cost rounded up to whole credits, at least 1 per request that ran. A planner section reserves 5 credits and typically costs 1–2. `DAILY_CREDIT_CEILING` = 300 credits per user per rolling 24 hours.
- Env: `ANTHROPIC_API_KEY` (server only; without it, and without the service-role key, AI writing is shown as unavailable and manual editing still works). `OMNIX_AI_FAKE` is for local tests only (see §3.3).

## 9. Testing strategy

| Layer       | Tool                                                | Covers                                                                                                       |
| ----------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Unit        | Vitest                                              | tool engines, zod schemas, entitlement logic, credit math, prompt builders                                   |
| Component   | Vitest + Testing Library + axe                      | accessibility of UI primitives and tools                                                                     |
| Database    | pgTAP via `supabase test db`                        | every RLS policy, limit functions, credit functions                                                          |
| Integration | Vitest against local Supabase + Stripe CLI fixtures | webhook handling, checkout, AI route with a fake provider adapter (test-only, never reachable in production) |
| E2E         | Playwright (Chromium, WebKit, mobile viewport)      | sign-up → tool → project → planner → upgrade (Stripe test mode)                                              |
| CI          | GitHub Actions                                      | typecheck, lint, unit, db tests, e2e on preview deploys                                                      |

## 10. Dependencies (planned)

`next`, `react`, `typescript`, `tailwindcss` v4, `@supabase/supabase-js`, `@supabase/ssr`, `stripe`, `zod`, `@radix-ui/*` (via shadcn), `lucide-react`, `next-themes`, `cmdk`, `@cantoo/pdf-lib` (maintained fork of `pdf-lib`, same API), `fflate` (ZIP), `qrcode`, `@upstash/ratelimit`, `@upstash/redis`, `@anthropic-ai/sdk`, `openai` (adapter, optional), `react-markdown` + `rehype-sanitize`, `docx` (Pro export), `@sentry/nextjs`, `resend`.
Dev: `vitest`, `@testing-library/react`, `@axe-core/playwright`, `playwright`, `eslint`, `prettier`, `supabase` CLI, Stripe CLI.
Exact versions are pinned at scaffold time to the latest stable releases.

## 11. Environments

| Env        | Supabase                   | Stripe                            | Vercel                     |
| ---------- | -------------------------- | --------------------------------- | -------------------------- |
| Local      | Supabase CLI (Docker)      | Test mode + Stripe CLI forwarding | `pnpm dev`                 |
| Preview    | Separate "staging" project | Test mode                         | Preview deployments per PR |
| Production | Production project         | Live mode                         | Production                 |

## 11a. Local machine prerequisites (not yet installed on this computer)

Node.js LTS, pnpm (via Corepack), Git, Docker Desktop (for local Supabase), Supabase CLI, Stripe CLI.

## 12. Estimated operating costs

List prices as known at time of writing; **verify each before committing**. USD/month.

| Item                                                             | Pre-launch / beta | Launch (≤ 2k users)                     | Growth (≈ 10k users)          |
| ---------------------------------------------------------------- | ----------------- | --------------------------------------- | ----------------------------- |
| Vercel (Pro required for commercial use)                         | 20                | 20                                      | 20–150 (usage)                |
| Supabase (Pro; free tier pauses idle projects and lacks backups) | 0–25              | 25                                      | 25 + compute add-ons ≈ 60–150 |
| Supabase staging project                                         | 0 (free tier)     | 0–10                                    | 10                            |
| Upstash Redis                                                    | 0                 | 0–10                                    | 10–30                         |
| Resend (transactional email)                                     | 0                 | 0–20                                    | 20                            |
| Sentry                                                           | 0                 | 0–26                                    | 26                            |
| Domain + DNS                                                     | ~2                | ~2                                      | ~2                            |
| Google Workspace / support inbox (optional)                      | 7                 | 7                                       | 14+                           |
| **Fixed subtotal**                                               | **≈ $30–55**      | **≈ $55–120**                           | **≈ $180–400**                |
| AI provider                                                      | dev usage ≈ 10–30 | ≤ allowance caps (§8)                   | ≤ allowance caps              |
| Stripe processing                                                | —                 | 2.9% + $0.30 per charge, + 0.7% Billing | same                          |
| Stripe Tax (if enabled, F-8)                                     | —                 | 0.5% of taxed transactions              | same                          |

**Unit economics at proposed limits (worst case: user exhausts AI allowance):**

|                                     | Plus $7.99  | Pro $19.99   |
| ----------------------------------- | ----------- | ------------ |
| Stripe (2.9% + $0.30 + 0.7%)        | −$0.59      | −$1.02       |
| Stripe Tax (0.5%)                   | −$0.04      | −$0.10       |
| AI at full allowance                | −$0.60      | −$2.00       |
| **Contribution before fixed costs** | **≈ $6.76** | **≈ $16.87** |

Break-even on a ~$120/month launch stack ≈ 18 Plus or 8 Pro subscribers. Legal setup (ToS / privacy policy review, entity formation) is a one-time cost outside this table.
