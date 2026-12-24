# Design Specification

Household Budget UI foundations, anchored on Apple’s Human Interface Guidelines: **Clarity**, **Hierarchy**, **Deference**, **Consistency**, **Accessibility**, **Feedback**, and **Progressive Disclosure**.

This document is the source of truth for spacing, type, color, shape, and interaction. Shared primitives in `src/components/ui/` implement these rules. Existing pages migrate in later PRs.

## Principles

- **Clarity.** Labels, amounts, and status read at a glance. Financial figures use tabular numbers. Status never depends on color alone.
- **Hierarchy.** One page title, then section titles, then card titles. Size, weight, and spacing — not decoration — establish rank.
- **Deference.** Chrome stays quiet so ledger numbers remain the focus. Surfaces are flat; shadows appear only on overlays.
- **Consistency.** One spacing scale, one type scale, one chart palette, one set of controls.
- **Accessibility.** WCAG AA contrast, 44px touch targets on mobile, visible focus, semantic landmarks, and reduced-motion support.
- **Feedback.** Hover, pressed, disabled, loading, empty, and error states are explicit.
- **Progressive disclosure.** Show the decision first; reveal detail in drawers, tabs, and helper text.

## Spacing

Single strict scale on a **4px base / 8px major rhythm**.

| px | Tailwind |
|----|----------|
| 4  | `1` |
| 8  | `2` |
| 12 | `3` |
| 16 | `4` |
| 24 | `6` |
| 32 | `8` |
| 48 | `12` |

Allowed spacing utilities use only `0` (reset) or `1, 2, 3, 4, 6, 8, 12`.

### Banned

All half-steps and off-scale values, including:

- `*.5` (`py-1.5`, `gap-2.5`, `mt-0.5`, …)
- `p-5`, `p-7`, `p-9`, `p-10` and the same steps on `px` / `py` / `pt` / `pr` / `pb` / `pl`
- `gap-5`
- `m[trblxy]?-5` (`m-5`, `mt-5`, `mx-5`, …)
- `space-[xy]-5`
- Arbitrary `[...px]` spacing on padding, margin, gap, and space utilities (`p-[18px]`, `gap-[10px]`, …)

`npm run check:design` enforces this list. PR 1 scans `src/components/ui` only; PR 2 adds the shell, dashboards, and dashboard components; later PRs expand the scan as remaining pages migrate.

### Standard assignments

| Role | Classes |
|------|---------|
| Mobile gutter | `px-4` |
| Desktop gutter | `px-6` |
| Page top | `pt-6` |
| Page bottom | `pb-12` |
| Major section gap | `space-y-8` |
| Page-level card | `p-6` |
| Compact card / row | `p-4` |
| Card grid | `gap-4` |
| Button group | `gap-2` |

## Typography

Native system font stack:

```css
-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Segoe UI", Roboto, Helvetica, Arial, sans-serif
```

| Role | Size / line | Weight | Tailwind |
|------|-------------|--------|----------|
| Page title (`<h1>`, exactly one per page) | 24 / 32 | 600 | `text-2xl font-semibold tracking-tight` |
| Section title | 18 / 28 | 600 | `text-lg font-semibold` |
| Card title | 16 / 24 | 600 | `text-base font-semibold` |
| Big stat number | 28 / 36 | 600 | `text-[28px] leading-9 font-semibold tabular-nums` |
| Body | 14 / 20 | 400 | `text-sm` |
| Label / overline | 12 / 16 | 500, uppercase, tracking-wide | `text-xs font-medium uppercase tracking-wide` |
| Caption | 12 / 16 | 400 | `text-xs` |

Rules:

- Minimum text size is **12px** (`text-xs`). No 10px labels.
- Weights are **400 / 500 / 600** only.
- All dollar amounts, percentages, and numeric table columns use **`tabular-nums`** and **right alignment**.

## Color

Light scheme only (`color-scheme: light`).

### Surfaces and ink

| Token | Hex | Notes |
|-------|-----|-------|
| `canvas` | `#f6f7f9` | Page background |
| `surface` | `#ffffff` | Cards, inputs, overlays |
| `surface-subtle` | `#f6f7f9` | Nested wells, table headers |
| `border` | `#e2e8f0` | Hairline dividers |
| `border-strong` | `#64748b` | 4.76:1 on white; meets 3:1 UI contrast |
| `ink` | `#1a1f2e` | Primary text |
| `ink-muted` | `#5c6478` | Secondary text |
| `accent` | `#1a1f2e` | Primary actions |
| `focus` | `#2563eb` | Focus ring |

Existing Tailwind keys (`ink`, `ink-muted`, `surface`, `surface-card`, `health-*`) stay in place so current pages keep building.

### Status (WCAG AA ≥ 4.5:1 on tinted backgrounds)

| Token | Text | Background | Contrast |
|-------|------|------------|----------|
| `positive` | `#166849` | `#e8f5f0` | 6.03:1 (`#1b7f5a` measured 4.43:1, so green text is darkened) |
| `warning` | `#92400e` | `#fffbeb` | 6.84:1 |
| `destructive` | `#c03530` | `#fcecea` | 4.83:1 |

Never rely on color alone for status. Pair color with a label, icon, or shape.

### Chart palette

| Series | Hex |
|--------|-----|
| Inflow | `#1b7f5a` |
| Outflow | `#c03530` |
| Net | `#1a1f2e` |
| Target | `#2563eb` |
| Neutral | `#64748b` |

Chart fills may use the original inflow green; status **text** uses `#166849`.

## Shape and elevation

| Element | Radius |
|---------|--------|
| Page cards | `rounded-2xl` (16px) |
| Nested cards / tables | `rounded-xl` (12px) |
| Buttons / inputs | `rounded-lg` (8px) |
| Pills | `rounded-full` |

Hairline `border` everywhere. Do not mix `ring-1` and `border` on the same control. Shadows only on the overlay drawer and tooltips.

## Accessibility and touch

- Mobile touch targets: **44px** minimum height. Compact desktop rows: **36px** minimum.
- Visible **2px** `:focus-visible` ring in `#2563eb`, offset 2px.
- Semantic landmarks (`header`, `nav`, `main`, `section`).
- Visible labels on every field. Tables use `scope="col"`.
- Dialogs, tabs, and status updates expose accessible roles (`dialog`, `tablist` / `tab`, `status` / `alert`).
- Honor `prefers-reduced-motion: reduce`.
- Layout remains usable at 200% zoom.

## Shared primitives

`src/components/ui/` exports:

- `PageHeader` — single `<h1>`, optional subtitle and actions
- `Card` — `page` (`p-6 rounded-2xl`) or `compact` (`p-4 rounded-xl`)
- `StatTile` — overline label and tabular big number
- `Button` — primary / secondary / ghost / destructive, with hover, pressed, disabled, and focus-visible
- `Badge` — status chip with a leading dot or icon
- `StatusBanner` — `role="alert"` for destructive, `role="status"` otherwise
- `Field`, `TextInput`, `SelectInput` — labeled controls with helper and error text
- `Tabs` — keyboard-accessible tab list
- `EmptyState`, `LoadingState`, `ErrorState`

Page migrations (PRs 2–4) adopt these primitives without changing ledger behavior.
