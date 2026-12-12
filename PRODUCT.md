# OMNIX — Product Definition

> Status: **Draft for founder approval** · Last updated 2026-12-11

## 1. Mission

Make entrepreneurship, creativity, productivity and digital opportunity accessible through one unified platform. OMNIX is an ecosystem, not a bag of utilities: every tool, project and AI session should feed a single account, a single history, and (later) a single economy (OMX Credits).

## 2. Product principles

1. **Real or not at all.** Nothing ships that pretends to work. No fake testimonials, user counts, "coming soon" buttons that look live, or mocked AI output. Unbuilt modules appear only as clearly labelled roadmap items.
2. **Private by default.** If a task can run in the browser (file conversion, PDF handling, image work), it runs in the browser. Files never touch our servers unless the user explicitly saves them.
3. **One account, one memory.** Favorites, activity, projects and search work across every module.
4. **Calm power.** Dense, capable interfaces without noise: few colours, little motion, fast keyboard paths.
5. **Fair limits.** Free is useful on its own. Paid plans buy capacity and depth, not the removal of artificial friction.

## 3. Target users (Phase 1)

| Persona                        | Need                                                    | What OMNIX gives them in Phase 1               |
| ------------------------------ | ------------------------------------------------------- | ---------------------------------------------- |
| **Aspiring founder**           | Turn an idea into a credible plan                       | AI business planning workspace, saved projects |
| **Solo operator / freelancer** | Quick, trustworthy everyday utilities                   | Local-first tools (PDF, image, invoice, QR …)  |
| **Creator**                    | Fast asset prep without uploading files to random sites | Private image and document utilities           |
| **Student / career switcher**  | Learn by doing, low cost                                | Generous Free tier                             |

## 4. Ecosystem modules (long term)

| Module                | Purpose                                                                     | Phase                                       |
| --------------------- | --------------------------------------------------------------------------- | ------------------------------------------- |
| **OMNIX Tools**       | Catalogue of functional utilities, local-first                              | **1**                                       |
| **OMNIX AI**          | Provider-agnostic AI features; first surface is the business planner        | **1** (planner only)                        |
| **OMNIX Workspace**   | Persistent projects; later teams, sharing, docs                             | **1** (personal projects only)              |
| **OMX Credits**       | Unified usage currency for AI and premium actions                           | 1 (internal metering only), 2 (purchasable) |
| **OMNIX Launch**      | Guided path from plan to live business (domains, landing pages, checklists) | 3                                           |
| **OMNIX Marketplace** | Templates, services, creator listings; payouts via Stripe Connect           | 4                                           |

## 5. Phase 1 scope

### 5.1 Public landing page

- Explains OMNIX, shows the real Phase 1 product (actual screenshots or live tool demos), pricing, FAQ, legal links.
- Tools that work without an account can be tried directly from the landing page (decision F-6).
- **Acceptance:** Lighthouse ≥ 95 on performance, accessibility, best practices and SEO; no claims about unbuilt features.

### 5.2 Registration and login

- Email + password with email verification; password reset; magic link (optional, F-5); Google OAuth (optional, F-5).
- **Acceptance:** cannot reach any `/app` route unauthenticated; sessions refresh server-side; brute force is rate-limited.

### 5.3 Personalized dashboard

- Greeting, recent projects, favorite tools, recent activity, plan and usage meters, suggested next steps derived from real data only.
- **Acceptance:** an empty state for a new user that leads somewhere useful; every number shown comes from the database.

### 5.4 Universal search (⌘K / Ctrl+K)

- One command palette over tools, the user's projects, settings pages and actions ("New business plan").
- Tool search is client-side and instant; project search uses Postgres full-text search, restricted to the owner by RLS.
- **Acceptance:** fully keyboard-operable; screen-reader announced; results in < 150 ms p95 for typical accounts.

### 5.5 Functional digital utilities (initial set, F-7)

All run **entirely in the browser**:

| Tool                                                                      | Notes                                                                        |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| PDF merge / split / reorder                                               | `pdf-lib`, no upload                                                         |
| Image compress / resize / convert (JPEG, PNG, WebP, AVIF where supported) | Canvas / WebCodecs                                                           |
| Invoice generator → PDF                                                   | Saved as a project (all plans, within the project limit) or exported locally |
| QR code generator (URL, text, vCard, Wi-Fi)                               | SVG / PNG export                                                             |
| Password & passphrase generator                                           | `crypto.getRandomValues`; passphrases pending a vetted word list             |
| Word / character / reading-time counter                                   |                                                                              |
| JSON formatter & validator                                                |                                                                              |
| Colour contrast checker (WCAG)                                            |                                                                              |
| Case / slug converter                                                     |                                                                              |
| Unit & currency-free converters                                           | No live FX rates in Phase 1, so no stale-data risk                           |

Each tool must be fully working, tested, and listed in the tool registry with metadata (category, keywords, plan requirement, processing location).

### 5.6 Favorites and activity history

- Star any tool or project. Favorites sync across devices.
- Activity records **what** happened (tool opened, project edited, plan generated), never file contents or file names (privacy, see ARCHITECTURE §7).
- Users can view, filter and clear their history. Retention by plan (§6).

### 5.7 Persistent user projects

- Typed projects (`business_plan`, `invoice`, later more), autosave, rename, archive, delete, duplicate, export as JSON.
- Project count limited by plan.

### 5.8 AI business planning workspace

- Guided intake (idea, customer, problem, model, resources), then section-by-section generation: executive summary, problem/solution, market, competition, business model, go-to-market, operations, financial assumptions, risks, 30/60/90-day plan.
- Each section can be generated, regenerated, edited by hand and locked. Output is streamed.
- Usage is metered against the plan's monthly AI allowance; the remaining allowance is always visible.
- Exports: Markdown (all plans); PDF and DOCX (Pro, F-2).
- Clear disclosure that the content is AI-generated and is not legal or financial advice.

### 5.9 Account settings

- Profile (name, avatar), email change, password change, theme (system / light / dark), sessions sign-out-everywhere, data export (JSON), account deletion (with Stripe subscription cancellation).

### 5.10 Subscription management

- Pricing page, Stripe Checkout for upgrades, Stripe Customer Portal for card, invoices, plan changes and cancellation.
- Entitlements always validated on the server from webhook-synced state; the client UI is never trusted.

## 6. Memberships (configurable, F-2)

Prices and limits live in the `plans` table (see ARCHITECTURE §4) and can change without a deploy. Proposed starting values:

|                             | **Free**           | **Plus**                                 | **Pro**                    |
| --------------------------- | ------------------ | ---------------------------------------- | -------------------------- |
| Price                       | $0 / mo            | $7.99 / mo                               | $19.99 / mo                |
| Local utilities             | All core tools     | All core tools + batch mode (≤ 20 files) | All + batch (≤ 100 files)  |
| Saved projects              | 3                  | 25                                       | Unlimited (soft cap 1,000) |
| AI allowance (credits / mo) | 50 (≈ 1 full plan) | 600                                      | 2,000                      |
| Business plan exports       | Markdown           | Markdown                                 | Markdown, PDF, DOCX        |
| Activity history retention  | 30 days            | 1 year                                   | Unlimited                  |
| Favorites                   | 20                 | Unlimited                                | Unlimited                  |
| Support                     | Community / email  | Email                                    | Priority email             |

Credits are an internal unit in Phase 1 (1 credit ≈ a fixed slice of provider cost, see ARCHITECTURE §8). Users see "AI allowance" with a meter; buying credits comes in Phase 2.

## 7. Out of scope for Phase 1

Teams and sharing, public profiles, Marketplace, Launch, purchasable credits, mobile native apps, server-side file processing, third-party integrations, affiliate programme.

## 8. Success metrics (first 90 days after launch)

- Activation: ≥ 40% of sign-ups use a tool or create a project within their first session.
- Free → paid conversion ≥ 3%.
- Paid monthly churn ≤ 6%.
- AI cost ≤ 20% of paid revenue.
- Zero P1 security incidents; zero cross-tenant data exposure.

Analytics must be privacy-respecting (F-11).
