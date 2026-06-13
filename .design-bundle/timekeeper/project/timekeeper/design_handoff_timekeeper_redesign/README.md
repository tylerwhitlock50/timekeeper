# Handoff: Timekeeper — "Tally Light" Dark Redesign

## Overview
A modern, bold, dark-themed redesign of **Timekeeper**, a freelance time-tracking & invoicing app. It covers all four screens of the existing app — **Timer** (clock in/out), **Entries** (time log), **Clients** (roster + rates + projects), and **Invoices** (builder + history) — plus a persistent global timer bar and an in-app theme "Tweaks" panel.

The aesthetic — codenamed **"Tally Light"** — is a near-black, high-contrast technical interface where the running clock is the showpiece (large tabular monospace numerals that glow). **White is the brand/primary color**; a single **electric-lime** signal is reserved exclusively for the live/recording state.

## About the Design Files
The files in this bundle are **design references created in HTML/React-via-Babel** — prototypes showing the intended look and behavior. They are **not production code to copy directly**.

The task is to **recreate these designs inside the existing Timekeeper codebase** (the `src/` folder: React 18 + TypeScript + Vite + react-router-dom + @tanstack/react-query), using its established patterns:
- Keep the existing routes (`/`, `/entries`, `/clients`, `/invoices`), `Layout` + `Outlet` structure, and the `api` / react-query data layer in `src/api.ts`.
- Replace the styling in `src/app.css` and the JSX in the page/component files with the new design.
- The prototype uses an in-memory mock store (`store.jsx`); **ignore that** — the real app already has its data layer. Map the visual components onto the real `useQuery`/`useMutation` calls that already exist.

## Fidelity
**High-fidelity (hifi).** Final colors, typography, spacing, radii, and interactions are specified below and should be recreated faithfully. All values are exact.

---

## Design Tokens

All tokens are CSS custom properties. Several are **user-tweakable at runtime** (see Tweaks Panel) — implement them as CSS variables so they can be themed.

### Colors
| Token | Value | Use |
|---|---|---|
| `--bg` | `#08090b` | App background (near-black) |
| `--bg-1` | `#0d0e11` | Panels / cards |
| `--bg-2` | `#14161b` | Inputs / raised surfaces |
| `--bg-3` | `#1c1f26` | Hover surfaces |
| `--line` | `rgba(255,255,255,0.075)` | Hairline borders |
| `--line-2` | `rgba(255,255,255,0.14)` | Stronger borders |
| `--text` | `#f3f4f6` | Primary text |
| `--muted` | `rgba(243,244,246,0.55)` | Secondary text |
| `--faint` | `rgba(243,244,246,0.34)` | Tertiary / labels |
| `--ghost` | `rgba(243,244,246,0.16)` | Placeholders / disabled |
| `--accent` | `#f4f4f5` (tweakable) | Primary actions, active nav, big clock idle |
| `--on-accent` | `#0a0b0d` | Text/icon on accent fills |
| `--live` | `#c8f135` (tweakable) | **Live/recording only** — tally light, pulse, glow |
| `--pos` | `#5ef0a8` | Positive / billed badges |
| `--warn` | `#ffb454` | Warnings (reserved) |
| Clock-out red | `#ff5a5a` | Clock-out / destructive button |

**Accent options** (tweak): `#f4f4f5` (white, default), `#6c8cff` (blue), `#ff6b3d` (orange), `#2de1c2` (teal), `#c8f135` (lime).
**Live options** (tweak): `#c8f135` (default), `#5ef0a8`, `#ff6b3d`, `#6c8cff`.
> When accent is a light color, on-accent text = `#0a0b0d`; when dark, `#fafafa` (computed by luminance > 150).

### Typography
- **Display / UI / sans:** `'Space Grotesk'`, weights 400/500/600/700. Google Fonts.
- **Data / numerics / mono:** `'JetBrains Mono'`, weights 400/500/600/700. Google Fonts. Used for ALL numbers, timestamps, labels/eyebrows, table figures, the big clock.
- Numerics use `font-variant-numeric: tabular-nums`.

Type scale (key sizes):
| Element | Font | Size | Weight | Tracking |
|---|---|---|---|---|
| Page H1 | Space Grotesk | 40px (mobile 30/26) | 700 | -0.03em |
| Hero big clock | JetBrains Mono | `clamp(56px, 11vw, 132px)` (mobile `clamp(52px,17vw,84px)`) | 700 | -0.04em |
| Stat value | JetBrains Mono | 30px (mobile 26) | 700 | -0.02em |
| Section title / eyebrow | JetBrains Mono | 10.5px | 600 | 0.2–0.24em, UPPERCASE |
| Field label | JetBrains Mono | 10px | — | 0.16em, UPPERCASE |
| Body / table cell | Space Grotesk | 13.5–14px | 400–600 | — |
| Nav item | Space Grotesk | 14px | 500 | — |

### Spacing / Radius / Shadow
- **Radius:** `--radius: 14px` (tweakable 2–26px); `--radius-sm = radius * 0.55`. Hero uses `radius + 6px`.
- **Density** (tweakable): compact `{gap:14, pad:16}`, regular `{gap:20, pad:22}` (default), comfy `{gap:28, pad:30}` — drives `--gap` and `--pad`.
- **Primary button glow:** `0 8px 24px rgba(accent,0.14)` + `inset 0 1px 0 rgba(255,255,255,0.25)`.
- **Big clock glow** (tweakable on/off): `text-shadow: 0 0 50px rgba(live,0.35)`.
- **Modal shadow:** `0 30px 80px rgba(0,0,0,0.6)`.
- **Film grain** (tweakable on/off): fixed full-screen SVG fractal-noise overlay, `mix-blend-mode: overlay`, opacity 0.5, `pointer-events:none`, `z-index:999`.

---

## Layout / Shell

**Two-column grid:** `grid-template-columns: 248px 1fr;` filling `100vh`.

1. **Left rail (248px):** vertical sidebar.
   - Wordmark: 34px rounded accent square with an hourglass glyph (`--on-accent` icon) + "Timekeeper" (16px/700) + mono sub-label "TW · ANALYTICS".
   - Nav group labeled "WORKSPACE": Timer, Entries (count badge), Clients (count), Invoices (count). Each: 18px icon + label + right-aligned mono count. Active item = `--bg-3` fill + a 3px accent bar bleeding off the left edge with an accent glow.
   - Foot (pushed to bottom): two mini stat cards — "TRACKED TODAY" (Xh) and "UNBILLED" ($).

2. **Main column:** flex column.
   - **Global timer bar (60px, sticky):** always visible across all screens. Running state: pulsing lime dot + "RECORDING" tag + `client · project — description` (click → Timer) + right-aligned mono clock (22px) + red "Clock out" pill. Idle state: faint "Idle" + "No timer running" + `00:00:00` + "Start a timer" button.
   - **Scroll viewport** (`.view`, padding `34px 38px 80px`) containing the active screen, inner max-width 1080px centered.

---

## Screens / Views

### 1. Timer (`/`, src/pages/TimerPage.tsx)
**Purpose:** Clock in/out; see today at a glance.
**Layout:** Page header (eyebrow = full date, H1 = "On the clock." when running / "Ready when you are." when idle) → **Hero** → **Stat strip (4-up)** → **"Today's timeline"**.

- **Hero (running):** `--bg-1` with a top radial lime wash, lime-tinted border. Contains: "RECORDING" lime dot-badge + `client · project`; the **big clock** `HH:MM:SS` (hours full white, `:MM` and `:SS` in `--muted`, glow on); a mono meta row "STARTED 9:23 PM · $X EARNED · $175/HR" (earned ticks up live); an underline-style description input; a red **"Clock out"** button (`.btn-clock.out`, 17px/700, icon + label).
- **Hero (idle):** "Idle" badge; greyed `00:00:00`; a **composer** (2-col grid): Client `<select>`, Project `<select>` (disabled until client chosen), full-width Description input; a white **"Clock in"** button (disabled until a client is selected, with helper text "Select a client to begin").
- **Stat strip (4 tiles):** Today (hours, live + lime when running, 7-day sparkline), Earned today ($), This week (hours), Unbilled ($). Tile = `--bg-1`, mono label w/ 13px icon, 30px mono value, faint sub-line; `.hot` variant colors value lime + sparkline lime.
- **Today's timeline:** panel; each row = `92px 1fr auto` grid → time range (mono) · `description` + `client · project` sub · hours (or a "live" badge for the running entry).

### 2. Entries (`/entries`, src/pages/EntriesPage.tsx)
**Purpose:** Browse, filter, edit, delete the full time log.
**Layout:** Header ("Log" eyebrow, "Time entries" H1, sub-copy) + "Add entry" primary button → filter panel → table panel.
- **Filter bar:** Client select, Status select (All/Unbilled/Billed), Search input (description or client), right-aligned mono summary `N entries · Xh · $Y`.
- **Table columns:** Date (date + time stacked, mono/faint) · Client/Project · Description · Hours (num) · Rate (num/faint) · Amount (num/strong) · Status (badge: `INV-xxxx` pos-badge if billed, else "Unbilled") · row actions (Edit / Delete, **revealed on row hover**). Billed rows have no actions.
- **Add/Edit modal (EntryForm, src/components/EntryForm.tsx):** 2-col form — Client, Project, Description (span 2), Date, Start, End (with a segmented **Time | Hours** toggle that swaps the end input between a time picker and a numeric duration), Rate (placeholder = client default). Validates end > start / duration > 0.

### 3. Clients (`/clients`, src/pages/ClientsPage.tsx)
**Purpose:** Manage clients, rates, contacts, projects.
**Layout:** Header ("Roster" / "Clients") + "Add client" → responsive card grid (`minmax(330px,1fr)`), archived clients in a separate "Archived" section (cards at 0.5 opacity).
- **Client card:** avatar (42px rounded mono initials) + name (+ "archived" badge) + contact line + right-aligned mono rate `$X/h`; a stats row (`Xh tracked`, `$Y unbilled` pos-badge); a "Projects" row of badges each with an archive/restore × button; an inline "New project…" add form; Edit / Archive link buttons.
- **Client editor modal:** Name, Default rate, Contact name, Email, Billing address (span-2 textarea).

### 4. Invoices (`/invoices`, src/pages/InvoicesPage.tsx)
**Purpose:** Build an invoice from unbilled time; review history.
**Layout:** Header ("Billing" / "Invoices") → **3-up stat strip** (Lifetime billed, Unbilled `.hot`, Active clients) → **New invoice** builder → **Invoice history** table.
- **Builder:** "Bill to" client select. On select, a table of that client's unbilled completed entries appears, **all preselected**. Each row is a clickable checkbox row (`.chk` square, accent fill + check when on; unchecked rows dim to 0.45). A header checkbox toggles all. Footer bar: Notes input + selected-summary (`N entries · Xh`) + big mono total + "Create invoice" button.
- **History table:** Invoice # (mono) · Client · Issued (mono date) · Entries (num) · Total (num/strong) · View / Void actions (hover-revealed).
- **Invoice preview modal ("the PDF"):** mono-styled document — "Invoice" title + number + issued date; FROM / BILL-TO blocks; line-item table (Description + date/project sub, Hrs, Rate, Amount); right-aligned TOTAL DUE; notes; "Download PDF" button.

---

## Interactions & Behavior
- **Clock in:** requires a client; creates a running entry at the client's default rate; clears the description field; toast "Clocked in — timer running".
- **Clock out:** finalizes the running entry (sets `ended_at = now`), prepends it to entries, clears the timer; toast "Clocked out — entry saved". Available from BOTH the hero and the global bar.
- **Live ticking:** the hero clock, global-bar clock, "earned" figure, and Today/This-week stats update every 1s via `setInterval` while running.
- **Row action reveal:** table row actions are `opacity:0`, fade to 1 on `tr:hover` (120ms).
- **Toasts:** pill, bottom-center, auto-dismiss ~2.6s, slide-up entrance, lime check icon.
- **Modals:** overlay `rgba(4,5,7,0.7)` + 4px blur; panel rises 14px + fades over 200ms `cubic-bezier(.2,.8,.2,1)`; closes on overlay click or **Esc**.
- **Pulse animation:** lime dot expands a fading ring every 1.6s (`@keyframes pulse`).
- **Entrance:** each view fades in 300ms (`.fadein`).
- **Active-nav glow** on accent; **clock-out** button uses red glow.

## Responsive Behavior
Breakpoint **≤860px** (and a tighter pass at ≤480px):
- Shell → single column; **left rail hidden**, replaced by a **fixed bottom tab bar** (4 icon+label items, accent-glow active state, respects `safe-area-inset-bottom`).
- Global bar becomes **sticky top**; hides the "RECORDING" tag, shrinks clock to 18px, clock-out button becomes icon-only; at ≤480px the where-text hides too.
- Page header stacks; H1 → 30px (26px at ≤480); header button goes full-width.
- Stat strips → **2-up** (override inline grid templates).
- Hero padding shrinks; big clock rescales; Clock In/Out button full-width.
- Composer and all modal form grids → single column.
- Client grid → single column.
- Wide tables scroll horizontally inside their panel (`.tbl { min-width: 600px }`).
- Modals dock to the bottom as a slide-up sheet (rounded top corners only).

## State Management
The real app already has this via react-query in `src/api.ts` — reuse it. Visual components need:
- `timer.current` (running entry) — `useQuery(['timer'])` with `refetchInterval`.
- `clients.list`, `projects.list(clientId)`, `entries.list(filters)`, `invoices.list`.
- Mutations: `timer.start` (handle 409 "already running" → confirm + `stop_current`), `timer.stop`, `entries.create/update/remove`, `clients.create/update`, `projects.create/update`, `invoices.create` (opens PDF) / `invoices.remove`.
- Local UI state: selected filters, modal open/editing target, invoice selection `Set<id>`, the live `setInterval` tick, current route (already via router), and the **theme tweak values** (persist to localStorage).

---

## Tweaks Panel (theming)
The prototype includes a runtime theme panel. In the real app this can ship as a small Settings/Appearance control, or be dropped — but the underlying CSS variables should exist so the app is themeable:
- **Accent** color (5 options), **Live/record** color (4 options)
- **Density** (compact / regular / comfy) → `--gap`, `--pad`
- **Corner radius** slider (2–26px) → `--radius`
- **Timer glow** on/off, **Film grain** on/off

## Assets
- **Fonts:** Space Grotesk + JetBrains Mono (Google Fonts) — already imported via `<link>`; in a Vite app use `@fontsource/space-grotesk` + `@fontsource/jetbrains-mono` or a font `<link>`.
- **Icons:** a small inline-SVG set (24×24, 2px stroke, round caps) defined in `store.jsx` as `ICONS` — timer, list, users, invoice, play, stop, plus, check, x, dollar, calendar, trend, edit, trash, pdf, hourglass, etc. Swap for the codebase's existing icon library (e.g. lucide-react, whose names closely match) if one exists.
- No raster images. No external brand assets.

## Files (in this bundle)
- `Timekeeper.html` — entry; loads fonts, CSS, and the Babel/React scripts.
- `style.css` — **the full design system** (tokens, components, responsive). Primary styling reference.
- `app.jsx` — shell, routing, tweak→CSS-variable wiring, theme options.
- `store.jsx` — mock data store, formatters (`fmt`), and the `ICONS`/`Icon` set. *(Data layer is mock — for reference only; use the real `src/api.ts`.)*
- `ui.jsx` — primitives: Modal, Field, Select, Input, Stat tile, Toasts, Rail, GlobalBar, MobileNav.
- `views-timer.jsx`, `views-entries.jsx`, `views-clients.jsx`, `views-invoices.jsx` — the four screens + their modals.
- `tweaks-panel.jsx` — the theme panel shell (optional in production).

### Original codebase mapping (target = `src/`)
| Design file | Implement in |
|---|---|
| `views-timer.jsx` | `src/pages/TimerPage.tsx` |
| `views-entries.jsx` + EntryForm | `src/pages/EntriesPage.tsx` + `src/components/EntryForm.tsx` |
| `views-clients.jsx` | `src/pages/ClientsPage.tsx` |
| `views-invoices.jsx` | `src/pages/InvoicesPage.tsx` |
| `ui.jsx` Rail + GlobalBar + MobileNav | `src/components/Layout.tsx` |
| `style.css` | `src/app.css` |
| formatters in `store.jsx` | `src/lib/format.ts` (already exists — matches) |
