# OMNIX — Design System

> Status: **Draft for founder approval** · Last updated 2026-12-11

## 1. Concept: "Instrument"

OMNIX should feel like a precision instrument: calm graphite surfaces, hairline structure, one exact signal colour, and data set in monospace like readouts. Premium comes from restraint and craft (alignment, spacing, type), not from gradients, glows or glass.

**Signature motifs**

- **The Register mark** — a small crosshair `+` derived from the X in OMNIX, used as a corner marker on key panels, as the loading indicator, and in the logo lockup.
- **Hairline grid** — 1 px lines at low contrast define sections instead of heavy cards and shadows.
- **Readouts** — numbers (usage, credits, dates, file sizes) in mono, tabular figures, small caps labels above them.

**Avoid:** multi-stop gradients, glassmorphism, neon glow, floating 3D blobs, stock illustrations, emoji as UI, decorative animation.

## 2. Colour

Defined in OKLCH as CSS variables; Tailwind v4 maps them through `@theme`. Components use **semantic tokens only**, never raw values.

Implementation: `src/styles/tokens.css` defines each colour once as `light-dark(<light>, <dark>)`; `color-scheme` (set by `data-theme`, or the OS when JavaScript is off) picks the value. Tailwind's default palette is removed, so only these utilities exist: `canvas` (--bg), `surface`, `raised` (--surface-raised), `line`, `line-strong`, `fg` (--text), `fg-muted`, `fg-faint`, `accent`, `accent-fg`, `accent-subtle`, `success`, `warning`, `danger`, plus `paper` and `paper-ink`, a fixed light surface used only for previews of printed or scanned output such as QR codes (it does not change with the theme). Contrast is checked by `src/styles/tokens.test.ts`.

### Neutrals — "Graphite" (cool, slightly blue)

| Token               | Dark                     | Light                                                                                                             |
| ------------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `--bg`              | `oklch(0.16 0.006 260)`  | `oklch(0.985 0.002 260)`                                                                                          |
| `--surface`         | `oklch(0.195 0.007 260)` | `oklch(1 0 0)`                                                                                                    |
| `--surface-raised`  | `oklch(0.23 0.008 260)`  | `oklch(0.97 0.003 260)`                                                                                           |
| `--line` (hairline) | `oklch(0.30 0.008 260)`  | `oklch(0.90 0.004 260)`                                                                                           |
| `--line-strong`     | `oklch(0.40 0.01 260)`   | `oklch(0.80 0.006 260)`                                                                                           |
| `--text`            | `oklch(0.95 0.004 260)`  | `oklch(0.20 0.01 260)`                                                                                            |
| `--text-muted`      | `oklch(0.72 0.01 260)`   | `oklch(0.45 0.012 260)`                                                                                           |
| `--text-faint`      | `oklch(0.56 0.01 260)`   | `oklch(0.58 0.01 260)` (placeholders only: below 4.5:1 on surfaces, so never for readable text, even small hints) |

### Signal — "Ion" (the single accent)

| Token             | Dark                          | Light                         | Use                                                    |
| ----------------- | ----------------------------- | ----------------------------- | ------------------------------------------------------ |
| `--accent`        | `oklch(0.86 0.15 170)`        | `oklch(0.50 0.12 170)`        | primary buttons, focus rings, active nav, key readouts |
| `--accent-fg`     | `oklch(0.18 0.03 170)`        | `oklch(0.99 0 0)`             | text on accent                                         |
| `--accent-subtle` | `oklch(0.86 0.15 170 / 0.12)` | `oklch(0.55 0.13 170 / 0.10)` | selected rows, badges                                  |

Rule: the accent covers **< 5%** of any screen. It means "the thing to act on" or "live".

### Status

`--success` (green 150°), `--warning` (amber 75°), `--danger` (red 25°), `--info` (= accent family). Each has `-fg` and `-subtle` variants; status is never shown by colour alone (icon + text).

All text/background pairs must meet **WCAG 2.2 AA** (4.5:1 body, 3:1 large text and UI). Pairs are checked by an automated token contrast test in CI.

## 3. Typography

| Role                   | Typeface                                                              | Notes                                      |
| ---------------------- | --------------------------------------------------------------------- | ------------------------------------------ |
| UI & body              | **Geist Sans** (OFL, self-hosted via `next/font`)                     | Neutral, precise, excellent at small sizes |
| Readouts, code, data   | **Geist Mono**                                                        | Tabular numbers, labels, keyboard hints    |
| Display (landing only) | Geist Sans at tight tracking, or a founder-chosen display face (F-12) |                                            |

Scale (rem, 1.200 minor third, fluid on landing):
`xs 0.75 · sm 0.875 · base 1 · lg 1.125 · xl 1.35 · 2xl 1.62 · 3xl 1.94 · 4xl 2.33 · display clamp(2.5, 6vw, 4.5)`

- Body line-height 1.55; headings 1.15, tracking −0.02em at ≥ 2xl.
- Labels: mono, `xs`, uppercase, tracking +0.06em, `--text-muted`.
- Maximum line length 70ch.

## 4. Space, layout, shape

- 4 px base unit; spacing tokens `1,2,3,4,6,8,12,16,24` (× 4 px).
- App shell: 248 px sidebar (collapsible to 64 px), content max 1200 px, 12-column grid with 24 px gutters; mobile: bottom-sheet nav + top bar.
- Breakpoints: `sm 640 · md 768 · lg 1024 · xl 1280 · 2xl 1536`.
- Radius: `--radius-sm 4px` (inputs, chips), `--radius-md 8px` (buttons, panels), `--radius-lg 12px` (dialogs). No pill buttons except tags.
- Elevation: borders first. One shadow token for overlays only: `0 8px 24px oklch(0 0 0 / 0.25)` dark / `/0.08` light.

## 5. Motion

| Token           | Duration | Use                                     |
| --------------- | -------- | --------------------------------------- |
| `--motion-fast` | 120 ms   | hover, press, toggles                   |
| `--motion-base` | 180 ms   | menus, popovers, tabs                   |
| `--motion-slow` | 260 ms   | dialogs, sheets, page-level transitions |

Easing: `cubic-bezier(0.2, 0, 0, 1)` (enter), `cubic-bezier(0.4, 0, 1, 1)` (exit). Motion only communicates change of state or place. `prefers-reduced-motion: reduce` disables transforms and keeps opacity fades ≤ 120 ms. Theme switching uses the View Transitions API where supported, instant otherwise.

## 6. Iconography and imagery

- `lucide-react` at 1.5 px stroke, 16/20 px sizes, `currentColor`.
- Product imagery is real UI. No stock photography. Empty states use the Register mark and a single sentence plus an action.

## 7. Components (Phase 1 inventory)

| Group      | Components                                                                                                                               |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Actions    | Button (primary, secondary, ghost, danger; sm/md/lg; loading), IconButton, Link                                                          |
| Inputs     | TextField, TextArea, Select, Combobox, Checkbox, Switch, RadioGroup, Slider, FileDrop (states: idle, drag-over, processing, done, error) |
| Navigation | Sidebar, TopBar, MobileNav, Tabs, Breadcrumbs, CommandPalette (⌘K)                                                                       |
| Feedback   | Toast, InlineAlert, ProgressBar, Skeleton, UsageMeter (mono readout + bar), EmptyState                                                   |
| Overlays   | Dialog, Sheet, Popover, Tooltip, DropdownMenu                                                                                            |
| Data       | Table, List, Stat (Readout), Badge, PlanBadge, PrivacyBadge ("On-device")                                                                |
| Content    | MarkdownView (sanitized), SectionEditor (planner), CodeBlock                                                                             |

Each primitive ships with: keyboard behaviour (Radix), visible focus ring (`2px --accent`, 2px offset), dark/light snapshots, an axe test, and documented do/don't.

## 8. Accessibility

- Target WCAG 2.2 AA throughout.
- Skip link, landmark regions, one `h1` per page, logical heading order.
- Every interactive element reachable and operable by keyboard; focus never trapped except in modals (and released on close).
- Target size ≥ 24×24 px (44×44 on touch layouts).
- Live regions for streaming AI output (polite), toasts and search result counts.
- Forms: visible labels, errors linked via `aria-describedby`, no placeholder-only labels.

## 9. Voice and content

- Clear, confident, brief. Second person. No hype words ("revolutionary", "magic").
- Say what happens to data at the moment it matters ("This file never leaves your device.").
- Numbers are exact; limits are stated plainly ("3 of 3 projects used").

## 10. Brand assets needed (F-12)

Logo/wordmark (the Register mark is a working concept, not a final logo), favicon set, social preview image, email header. Until delivered, a typographic wordmark "OMNIX" in Geist Sans Semibold with tracking +0.08em is used.
