# OMNIX — Roadmap

> Status: **Draft for founder approval** · Last updated 2026-12-11

Each milestone ends with a **review checkpoint**: a working preview deployment, green CI, and a short demo note. The next milestone starts only after founder sign-off. Estimates are focused engineering days with AI-assisted development, and assume founder decisions arrive on time.

## Founder decisions required

| ID   | Decision                                                                                                  | Recommendation                                                          | Needed by                    |
| ---- | --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ---------------------------- |
| F-1  | Permanent project folder, GitHub org, and who owns each vendor account (Vercel, Supabase, Stripe, domain) | Company-owned accounts under a founder email, 2FA on all                | M0                           |
| F-2  | Plan limits and which features are Plus/Pro (PRODUCT §6)                                                  | Approve proposed table; revisit after 60 days of data                   | M5                           |
| F-3  | AI allowance per plan and maximum AI spend share of revenue                                               | Start at the proposed caps (≤ 10% of price)                             | M7                           |
| F-4  | Default AI provider and model; second provider for fallback                                               | Anthropic Claude as default, second adapter added only if needed        | M7                           |
| F-5  | Sign-in methods: email+password only, + magic link, + Google OAuth                                        | Email+password and Google at launch                                     | M2                           |
| F-6  | Can visitors use local tools without an account?                                                          | Yes for local tools (SEO + trust); account needed to save               | M3                           |
| F-7  | Final Phase 1 tool list                                                                                   | Approve the list in PRODUCT §5.5                                        | M3                           |
| F-8  | Sales tax/VAT: enable Stripe Tax; which countries to sell in at launch                                    | Enable Stripe Tax; launch US + EU/UK                                    | M6                           |
| F-9  | Billing policies: trials, annual plans, failed-payment grace period, refunds                              | No trial at launch, monthly only, 7-day grace, prorated upgrades        | M6                           |
| F-10 | Legal: entity, Terms of Service, Privacy Policy, AI disclaimer, minimum age                               | Counsel-reviewed documents before live billing; 16+                     | M8                           |
| F-11 | Analytics provider                                                                                        | Cookieless (Vercel Web Analytics or Plausible), no cookie banner needed | M8                           |
| F-12 | Brand assets: logo, wordmark, optional display typeface                                                   | Commission once the design direction is approved                        | M1 (placeholder wordmark OK) |
| F-13 | Supabase region (data residency)                                                                          | US East unless EU customers are the primary market                      | M0                           |

## Phase 1 — Foundation and core product

### M0 · Environment and accounts (founder + engineering, ~1 day)

- Install Node.js LTS, pnpm, Git, Docker Desktop, Supabase CLI, Stripe CLI (none are installed on the current machine).
- Choose a permanent project folder; create the GitHub repository.
- Founder creates and owns: GitHub org, Vercel team, Supabase org (prod + staging projects), Stripe account (test mode first), domain, Resend, Upstash, Sentry.
- **Exit:** `pnpm dev` runs locally; accounts exist; secrets stored in Vercel, not in the repo.

### M1 · Scaffold and design foundation (~3 days)

- Next.js (App Router, TS strict), Tailwind v4 tokens from DESIGN_SYSTEM.md, ESLint/Prettier, Vitest, Playwright, GitHub Actions CI.
- `lib/env.ts` with zod validation; security headers and CSP.
- Theme system (system/light/dark, no flash), app shell (sidebar, top bar, mobile nav), core UI primitives, 404/500 pages.
- Landing page structure with real copy (no fake stats or testimonials), pricing page reading from config.
- **Exit:** Lighthouse ≥ 95, axe clean, deployed preview.
- **Status (2026-12-11):** built on branch `m1-foundation`; typecheck, lint, 66 unit and 20 E2E tests pass, axe clean in both themes. Still open: Lighthouse run and Vercel preview deploy (needs the Vercel account and a pushed repository).

### M2 · Authentication and profiles (~3 days)

- Supabase local setup, first migrations (`profiles`, `plans` + seed), RLS + pgTAP tests.
- Sign up / sign in / sign out / verify email / reset password; optional magic link and Google OAuth (F-5).
- Route protection in `proxy.ts`; rate limiting on auth routes.
- **Exit:** E2E: new user signs up, verifies, lands on an empty dashboard; RLS tests pass.
- **Status (2026-12-11):** merged to `main` (PR #1): email + password with confirmation, sign-in, sign-out, password reset, protected routes, rate limiting, profiles and DB-driven plans. 21 pgTAP, 97 unit and 31 E2E tests pass. Google OAuth deferred until the founder creates a Google Cloud OAuth client; magic link not built (not in the approved F-5 default).

### M3 · Tools framework and first utilities (~5 days)

- Tool registry, tool page template, Web Worker harness, privacy badge ("Runs on your device").
- Ship the Phase 1 tool set (PRODUCT §5.5), each with unit tests and an E2E smoke test.
- `favorites` and `activity_events` tables + RLS; star/unstar; activity recorded on use.
- **Exit:** every listed tool works offline after load; no network request carries file data (verified in E2E).
- **Status (2026-12-11):** merged to `main` (PR #2): 11 local tools (merge PDF, split/reorder PDF, image compress/resize/convert incl. AVIF where the browser supports it, invoice → PDF, QR code, password generator, word counter, JSON formatter, contrast checker, case/slug converter, unit converter), public `/tools` pages and the workspace `/app/tools` with favorites and activity recording. 38 pgTAP, 187 unit and 72 E2E tests pass, including offline + no-upload checks for every file tool. Not yet built: the **passphrase** option (needs a vetted word list, e.g. the EFF list, added as a reviewed dependency or asset); activity viewing and retention are M4.

### M4 · Dashboard and universal search (~3 days)

- Dashboard: recent projects, favorites, activity, plan meter, empty states.
- ⌘K palette over tools, routes, actions and projects (`search_user_content`).
- Activity page with filter and clear.
- **Exit:** keyboard-only walkthrough passes; search p95 < 150 ms locally.
- **Status (2026-12-11):** built on branch `m4-dashboard-search`: dashboard (favorite tools, recent activity, plan meter, empty states), `/app/activity` with tool and period filters, "show older" paging and clear-all with confirmation, history retention by plan (enforced in the read policy and purged nightly by `pg_cron`), and the ⌘K / Ctrl+K palette over tools, pages and actions. 47 pgTAP, 205 unit and 78 E2E tests pass, including a keyboard-only walkthrough; search p95 is well under 150 ms on an index 50× today's size. **Moved to M5:** recent projects on the dashboard and project search (`search_user_content`), since the `projects` table arrives in M5.

### M5 · Persistent projects (~3 days)

- `projects` table + RLS + plan limit function; list, create, rename, duplicate, archive, delete, export JSON; autosave with conflict-safe `updated_at` checks.
- Invoice tool saves as a project.
- **Exit:** limit enforcement proven in DB tests and E2E (Free user blocked at 4th project with an upgrade path).
- **Status (2026-12-11):** built on branch `m5-projects`: `projects` table with RLS, column grants and a plan-limit trigger; projects list (active / archived) with a usage meter and "New invoice"; project page with autosave (conflict-safe on `updated_at`), rename, duplicate, archive / restore, JSON export and delete with confirmation; the invoice generator saves as a project; recent projects and a projects meter on the dashboard; project events in history; project search in the ⌘K palette via `search_user_content`. 71 pgTAP, 233 unit and 86 E2E tests pass. **Founder decision (2026-12-11):** every plan can save invoices as projects (Free: 3 in total), matching the pricing page.

### M6 · Subscriptions and entitlements (~4 days)

- Stripe products/prices (test mode), `billing_customers`, `subscriptions`, `stripe_events`.
- Checkout, Customer Portal, webhook with signature verification and idempotency.
- `lib/entitlements` and `requireEntitlement` wired into project creation and exports.
- Billing settings page: current plan, renewal date, manage button.
- **Exit:** Stripe CLI-driven tests for upgrade, downgrade, cancel, payment failure, duplicate and out-of-order events.
- **Status (2026-12-12):** built on branch `m6-billing`: billing tables with RLS; checkout and Customer Portal; signature-verified, idempotent, order-safe webhook; plan resolution from subscriptions with a 7-day past-due grace; `requireEntitlement` on project creation; billing page and pricing-page buttons. 97 pgTAP, 253 unit, E2E and 3 real-sandbox Stripe tests pass, and a real test-mode checkout and portal visit were checked by hand. **Founder decisions (2026-12-12):** Stripe Managed Payments (Stripe is merchant of record and handles sales tax/VAT, fraud and disputes, for an extra fee) instead of plain Stripe Tax, which supersedes the F-8 default; tax code "SaaS, business use"; prices shown plus tax where it applies. Export entitlements wait for the Pro export formats (M7).

### M7 · AI business planning workspace (~6 days)

- AI provider interface + Anthropic adapter (+ optional second adapter), feature routing config.
- `credit_ledger`, `ai_usage`, reservation/settlement functions; monthly grants.
- Planner: intake, section generation with streaming, regenerate, manual edit, lock, Markdown export; PDF/DOCX export for Pro.
- Usage meter in UI; per-user daily ceiling; AI disclosure.
- **Exit:** a full plan generated end-to-end on a staging key; credits debited exactly once per request, refunded on failure (integration-tested with the test-only fake adapter).
- **Founder decision (2026-12-12, F-3/F-4):** Anthropic Claude Haiku 5.5 for planner sections; allowances unchanged (Free 50, Plus 600, Pro 2,000 credits a month; 1 credit = $0.001). No second provider yet.
- **Status (2026-12-12):** built on branch `m7-planner`: provider interface, Anthropic and test-only fake adapters, credit ledger with reserve/settle/refund functions, streaming planner with 10 sections, regenerate, hand edits, locking, Markdown export (all plans) and PDF/DOCX export (Pro), allowance meter on the dashboard and planner, daily ceiling, AI disclosure. pgTAP, unit, credit-integration (`pnpm test:ai`) and E2E tests pass locally. **Still open for the exit:** a full plan written on staging with a real key (needs `ANTHROPIC_API_KEY` in Vercel and the migration pushed).

### M8 · Account settings, hardening and launch prep (~5 days)

- Profile, email/password change, sign out everywhere, data export, account deletion (with subscription cancellation).
- Security review (headers, RLS audit, secret scan, dependency audit), accessibility audit (WCAG 2.2 AA), performance pass.
- Legal pages from founder-approved text, privacy-respecting analytics, Sentry, status/health endpoint, backups verified.
- Switch Stripe to live mode, production Supabase, custom domain, email domain authentication (SPF/DKIM/DMARC).
- **Exit:** launch checklist signed off by founder.

**Phase 1 total: ≈ 33 engineering days** (roughly 7–9 calendar weeks including review cycles).

## Phase 2 — Depth (post-launch)

- Purchasable **OMX Credits** (Stripe one-time payments → `credit_ledger`).
- MFA, passkeys.
- More tools (driven by usage data), tool collections.
- OMNIX AI hub: additional AI assistants (pitch deck outline, marketing copy, financial model helper), all on the same metering.
- Annual plans and discounts (if approved).

## Phase 3 — OMNIX Workspace (teams) and OMNIX Launch

- Workspaces, members, roles, sharing, comments; RLS extended through membership.
- Launch: guided checklist from business plan to live business; domain search, landing page builder, legal templates (with partners).

## Phase 4 — OMNIX Marketplace

- Listings for templates and services, reviews, Stripe Connect payouts, moderation tools, trust & safety policies, marketplace fees.

## Risks

| Risk                                   | Mitigation                                                            |
| -------------------------------------- | --------------------------------------------------------------------- |
| AI costs exceed revenue                | Credit metering from day one, caps per plan, model routing config     |
| Scope creep from the ecosystem vision  | Strict milestone gates; modules beyond Phase 1 stay in docs only      |
| Stripe/entitlement drift               | Webhook re-fetches state; nightly reconciliation job added in Phase 2 |
| Cross-tenant data leak                 | RLS on every table, pgTAP tests required in CI, service role isolated |
| Legal exposure from AI business advice | Clear disclaimers, ToS review by counsel (F-10)                       |
