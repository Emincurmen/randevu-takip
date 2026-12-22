# Design System Master File — RandevuTakip Corporate Minimalist

**Project:** RandevuTakip Multi-Tenant SaaS
**Updated:** 2026-12-22
**Style:** Minimalism & Swiss Style (shadcn `dashboard-01` `variant="inset"`, Linear / Vercel / tweakcn inspired)
**Design Dials:** Variance 2/10 (Minimal) | Motion 2/10 (Subtle) | Density 7/10 (Standard Enterprise)
**Typography:** `Plus Jakarta Sans` (default), `Inter`, `Fira Sans`, `Poppins` + `Fira Code` (mono)

---

## Multi-Theme & Per-Theme Dark Mode Architecture

- **Single source of truth:** `data-palette`, `data-font`, `data-font-scale`, `data-radius`, and `.dark` live **exclusively on `<html>`**. Never apply `data-palette` to any inner wrapper element inside `<body>`.
- **Mutually exclusive CSS selectors:**
  - Light: `html:not(.dark)[data-palette="<id>"]` (`color-scheme: light`)
  - Dark: `html.dark[data-palette="<id>"]` (`color-scheme: dark`)
- **Complete surface parity:** Every palette defines all 31 tokens (`--background`, `--foreground`, `--card`, `--card-foreground`, `--popover`, `--popover-foreground`, `--primary`, `--primary-foreground`, `--brand-accent`, `--brand-accent-foreground`, `--secondary`, `--secondary-foreground`, `--muted`, `--muted-foreground`, `--accent`, `--accent-foreground`, `--destructive`, `--destructive-foreground`, `--border`, `--input`, `--ring`, `--sidebar*`, `--chart-1..5`) in **both** Light and Dark modes.
- **Persistence:** Quick mode toggles call `saveQuickThemeModeAction` (no `revalidatePath` so open overlays stay mounted) and cache presentation tokens in `localStorage["rt-theme-config"]` for zero-FOUC initial paint via inline `<head>` script.

### Available Palettes (6 Light + 6 Purpose-Built Dark)

| ID | Turkish Name | Tagline | Light BG / Primary | Dark BG / Primary |
|----|--------------|---------|--------------------|-------------------|
| `slate` | Kurumsal Nötr | Graphite Swiss | `#f7f8fa` / `#111827` | `#090b0f` / `#f3f5f8` |
| `ocean` | Kurumsal Mavi | Executive Steel | `#f6f8fb` / `#0369a1` | `#070d16` / `#38bdf8` |
| `indigo` | Gece Lacivert | Midnight Indigo | `#f7f8fc` / `#3730a3` | `#090a14` / `#818cf8` |
| `emerald` | Klinik Yeşil | Botanical Forest | `#f5f9f7` / `#047857` | `#07100c` / `#34d399` |
| `rose` | Estetik Gül | Editorial Bordeaux | `#faf7f8` / `#9f1239` | `#10090c` / `#fb7185` |
| `amber` | Sıcak Bronz | Warm Espresso | `#faf8f5` / `#92400e` | `#100d09` / `#f59e0b` |

*Note: Super Admin defaults to `slate` (Graphite Swiss) unless overridden.*

---

## Custom Corporate UI Kit (`src/components/ui-kit/`)

All custom components compose strictly on top of installed shadcn/ui (`radix-nova`) primitives:

- `page-header.tsx` (`<PageHeader />`) — Consistent eyebrow, title, description, and action bar
- `metric-card.tsx` (`<MetricCard />`) — Monochrome-anchored KPI card, hairline border, quiet icon, bold `tabular-nums` value, optional trend pill
- `status-badge.tsx` (`<StatusBadge />`) — Linear-style crisp dot + hairline pill balanced for light & dark across all palettes
- `segmented-control.tsx` (`<SegmentedControl />`) — Elevated pill bar with icons and optional numeric counts
- `section-card.tsx` (`<SectionCard />`) — Header-divided content card with consistent padding rhythm
- `data-table-shell.tsx` (`<DataTableShell />`) — Unified toolbar + bordered table surface + pagination footer
- `command-palette.tsx` (`<CommandPalette />`) — Global `⌘K` / `Ctrl+K` navigation, quick actions, and Light/Dark/System switcher

---

## Strict UI Prohibitions

- **No `border-l-4` info/stat cards** (sharp `border-l-[3px]` allowed ONLY on calendar `AppointmentBlock`).
- **No rainbow pastel KPI icon boxes** (icons remain subtle `text-muted-foreground`; reserve color strictly for semantic status and primary CTAs).
- **No raw HTML `<select>`** (always use shadcn `<Select>`).
- **No nested `data-palette` wrappers** (breaks dark mode and Radix portals).
- **Respect `prefers-reduced-motion`**, visible keyboard focus rings, and responsive breakpoints (`375px`, `768px`, `1024px`, `1440px`).
