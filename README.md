# Budget — Local-first household P&L & cash flow

Open-source household money tracker for a clear **P&L, cash flow, and loans** picture. Import bank CSVs, review month-to-date actuals, and follow year-to-date cash — all on your machine.

**Live Demo:** [https://colonel311.github.io/family-budget-app/](https://colonel311.github.io/family-budget-app/) — interactive sample household in the browser; edits stay in `localStorage`.

**App pages:** MTD Actuals · YTD Cash & P&L · Transactions · Rules · Import · Loans · Settings

**Stack:** Next.js 15 (App Router) · TypeScript · SQLite (Drizzle ORM, WAL mode) · Tailwind CSS · Recharts & d3-sankey

## Highlights

- **Local-first.** Next.js 15 + SQLite with Drizzle ORM and WAL mode. No bank logins, no cloud account.
- **Month-to-date actuals.** Month Switcher, Needs Attention strip, and editable recurring bills & sinking funds on MTD Actuals.
- **Categorization rules.** One-click rules from Transactions, plus a dedicated Rules page (`/rules`).
- **Configurable accounts.** Checking, card, and savings accounts in Settings.
- **One-click data safety.** Save a SQLite backup, download `budget.db`, and restore from a guarded confirmation in Settings.
- **Duplicate-safe CSV import.** Dry-run preview, source + transaction ID dedupe, and review signals for suspected same-file duplicates.
- **Apple HIG–aligned UI.** Shared primitives and tokens from [`docs/design-spec.md`](docs/design-spec.md), with automated spacing-token enforcement via `npm run check:design`.

## Visual tour (seeded demo)

Screenshots use `npm run db:seed` sample data at a 1280×800 desktop viewport.

| | |
|:---:|:---:|
| **MTD Actuals** — Month Switcher, Needs Attention, committed vs discretionary spend | **YTD Cash & P&L** — income-flow Sankey |
| ![MTD Actuals dashboard with month switcher, needs attention strip, committed spend, discretionary spend, and projected month-end cash](docs/screenshots/mtd-actuals.png) | ![YTD Cash and P&L Sankey showing income flowing to operating surplus, discretionary, committed, and one-off categories](docs/screenshots/ytd-sankey.png) |
| **Transactions** — search, filters, and override-safe ledger rows | **Import** — CSV drop zone with collapsed advanced column mapping |
| ![Transactions workbench with search, bucket filter, and seeded household ledger rows](docs/screenshots/transactions.png) | ![Import page with bulk CSV intake and collapsed custom column mapping](docs/screenshots/import.png) |
| **Loans** — balances, interest, and payoff math | **Settings** — backup, download, and guarded restore |
| ![Loans tracking page with remaining balance, monthly payment, and Family SUV payoff details](docs/screenshots/loans.png) | ![Settings data and backups panel with save, download, recent backup, and restore controls](docs/screenshots/settings-backups.png) |

## Quick start

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Try the demo (sample household)

```bash
npm run db:seed   # wipes ./data/budget.db and loads 12 months of sample data
npm run dev
```

**Do not run `db:seed` on a database that has your real imports** — it deletes everything in `budget.db` and rebuilds the demo.

### Use your own data

1. `npm run db:migrate` — creates an empty `data/budget.db` with tables (safe on first run).
2. `npm run dev` — open **Import** and add CSV or single transactions.
3. Your progress stays in `data/budget.db` between sessions (see [Your data & backups](#your-data--backups)).

If the dev app shows `Cannot find module './NNN.js'`, stop the server, run `rm -rf .next`, then `npm run dev` again (stale webpack cache after big changes).

### Verify

```bash
npm test                 # ledger invariants
npm run lint             # ESLint
npm run check:design     # spacing-token scan across src/
npm run build            # production build
npm run build:demo       # static GitHub Pages demo → out-demo/
```

Other commands:

- **Settings → Your data & backups** — save, download, list, and restore (no terminal)
- `npm run db:backup` — same as “Save backup now” from the command line
- `npm run db:migrate` — apply Drizzle migrations from `drizzle/` to `./data/budget.db` (existing installs without a migration journal are baselined automatically)
- `npm run db:generate` — regenerate SQL migrations after editing `src/db/schema.ts`
- `npm start` — serve the production build

## What the app includes

| In scope | Out of scope |
|----------|---------------------|
| SQLite ledger + duplicate-safe CSV import | Plaid / live banks |
| Immutable master + override layer | Auth / multi-user |
| Accrual spend **and** checking cash-flow lanes | Investments / net worth |
| MTD Actuals + YTD cash, P&L, Sankey & trends | Bill pay / money movement |
| Rules, splits, sinking funds, recurring bills, loans | |
| Configurable accounts (checking / card / savings) | |
| Local backup, download, and guarded restore | |
| Apple HIG UI with design-token checks | |

## Architecture

```mermaid
flowchart LR
  CSV[CSV import] --> Master[(master_transactions)]
  Master --> Ledger[effective ledger query]
  Rules[categorization_rules] --> Ledger
  Overrides[transaction_overrides] --> Ledger
  Splits[transaction_splits] --> Ledger
  Ledger --> MTD[MTD Actuals]
  Ledger --> YTD[YTD Cash and P&L]
  Ledger --> Workbench[Transactions workbench]
```

### Two accounting lanes

1. **Accrual-basis spend (MTD / YTD)** — purchases and card charges when they occur. Credit card payoffs and internal transfers are classified (`cc_payment`, `transfer`) and **excluded** from spend totals so nothing double-counts. `one_off` flags keep extraordinary items visible in YTD without distorting monthly run-rate buckets. Sinking funds accrue monthly reserves vs. cash paid.

2. **Aggregate cash flow (MTD / YTD)** — actual in/out on **checking** accounts (paychecks, bonuses, refunds, card payoffs) vs. a configurable monthly net cash target (default **+$500/mo** in the seed).

### Data model

- **`master_transactions`** — append-only import rows (`source` + `source_id` dedupe). Never updated by the UI.
- **`transaction_overrides`** — per-row bucket, `kind`, display name, `one_off`, notes, `excluded`.
- **`transaction_splits`** — split one master row across buckets; amounts must sum to the master **to the cent**.
- **`categorization_rules`** — merchant/keyword rules applied at read time; overrides win.
- **`accounts`** — configurable checking, card, and savings accounts.
- **`budget_settings`**, **`category_limits`**, **`recurring_bills`**, **`sinking_funds`**, **`loans`** — targets, checklists, and payoff tracking.

All dashboards and drill-downs call the same **`getEffectiveLedger()`** path in `src/lib/ledger.ts` so numbers tie out. Month boundaries, household timezone, sinking-fund year rules, and demo bucket overlaps are documented in [`docs/ledger-month-math.md`](docs/ledger-month-math.md).

Schema changes ship as versioned SQLite migrations under `drizzle/` (see [`docs/database-migrations.md`](docs/database-migrations.md)). SQLite opens in **WAL** mode (`journal_mode = WAL`) so reads can proceed while a backup is written.

### Health UX

Binary **green / red** only — on pace vs. monthly limits (spend % vs. month elapsed), cash projection vs. target, bills hit or overdue, sinking-fund coverage. Status always includes a text label.

## App tour (seeded demo)

1. **MTD Actuals** (`/`) — Month Switcher, Needs Attention strip, committed and discretionary month-to-date spend, projected month-end net cash, checking cash flow, suggested committed bills, discretionary bucket bars, and editable recurring bills & sinking funds.
2. **YTD Cash & P&L** (`/ytd`) — Sankey (click category nodes for merchant breakdown), monthly checking cash trend vs. target.
3. **Transactions** (`/transactions`) — search/filter, inline overrides, one-click categorization rules from a merchant, reset to master (master values shown).
4. **Rules** (`/rules`) — dedicated categorization rules management page for merchant/keyword patterns.
5. **Import** (`/import`) — tabbed intake: **bulk** CSV (dry-run + commit), **single** manual transaction, **loans** setup form. Advanced column mapping stays collapsed until you need it. Template: `public/sample-import-template.csv`.
6. **Loans** (`/loans`) — tracking only: balances, interest to date/YTD, lifetime & payoff savings (setup lives under Import → Loans).
7. **Settings** (`/settings`) — net cash target, discretionary limits, configurable Accounts (checking / card / savings), committed-bill suggestions, and **backup / restore** for `budget.db`.

When your real-world calendar is past the seeded data, APIs default **as-of** to the latest transaction date so the demo still populates.

## Your data & backups

This budget app is **local-first**: your budget lives in a single **SQLite** file on your machine (a compact database format, like a spreadsheet file the app reads and writes). Nothing is uploaded to our servers, and your live database is **not** stored in Git.

| Item | Location |
|------|-----------|
| **Database** | `data/budget.db` (default) |
| **Backups** | `data/backups/budget-<timestamp>.db` |
| **Custom path** | `DATABASE_URL=/path/to/my.db npm run dev` |

### What is stored

Transactions (master + overrides), categorization rules, accounts, loans, budget targets, recurring bills, and sinking funds — everything you need to resume exactly where you left off.

### Save your progress (Settings GUI)

Open **Settings** (`/settings`) and scroll to **Your data & backups**:

1. **Save backup now** — writes a timestamped copy under `data/backups/` (uses SQLite’s online backup so the file is consistent even while the app is running).
2. **Download my data** — saves the current `budget.db` through the browser (handy for Dropbox, iCloud, USB, etc.).
3. **Recent backups** — download any earlier snapshot from the list.

Optional terminal equivalent: `npm run db:backup` at the project root.

**Do not** run `npm run db:seed` on a database you care about — it wipes and reloads the demo.

### Restore (Settings GUI)

In **Your data & backups**, choose a `.db` file under **Restore from a file**. Confirm the prompt — your **current** database is auto-backed up first, then replaced. The page reloads when finished.

Manual restore (if you prefer files on disk): stop the dev server, replace `data/budget.db` with your copy (or point `DATABASE_URL` at it), then `npm run dev`.

### New computer or `git clone`

1. Clone the repo and `npm install`.
2. Copy your saved `budget.db` into `data/budget.db` **or** set `DATABASE_URL`.
3. Run `npm run db:migrate` only if the schema changed in a release (safe; it does not delete rows).
4. **Do not** run `db:seed` unless you want the demo again.

### Cloud agents (e.g. Cursor / Grok Build)

Preview VMs are for trying the app. For long-term use, run the project on **your own Mac/PC/Linux** and keep backing up `budget.db`.

## CSV template

Download from the Import page or use `public/sample-import-template.csv`:

```csv
Date,Account,Merchant,Description,Amount,Transaction ID
2025-12-01,Chase Checking,ACME CORP PAYROLL,Direct deposit,4850.00,pay-2025-12-01
```

Amounts are dollars; debits may be negative. `Transaction ID` is optional but recommended for idempotent re-imports.

## Tests

`npm run lint` runs ESLint. `npm test` verifies:

1. Master rows unchanged after overrides / resets
2. Split sums must match master amounts
3. Transfers and CC payoffs excluded from accrual spend math
4. MTD bucket totals reconcile with the ledger
5. Import date normalization, mapping validation, and duplicate preview

`npm run check:design` scans every page and component in `src/` against the spacing scale in [`docs/design-spec.md`](docs/design-spec.md).

## Roadmap

Sequenced plan (one feature ≈ one PR; Patrick go-ahead before each). **Baseline:** `main` @ `e86c840` (2026-12-25). **Live demo:** [GitHub Pages](https://colonel311.github.io/family-budget-app/).

### v0.2 wrap-up: foundations (Dec 2026)

- **Shipped (100%):** Hardening H1–H4 (PRs #10, #16–#18); Apple HIG UI (PRs #11–#14); README screenshots & YTD Sankey (PR #15); month switcher, editable bills & funds, rules UI, needs-attention strip (PRs #19–#20, #22); browser-only demo (PR #21); Configurable Accounts — **FBA-12** (PR #23); **FBA-21** CI lint & API tests (PR #25); **FBA-20** Drizzle single-source schema/migrations (PR #26, see [docs/database-migrations.md](docs/database-migrations.md)). PRs #10, #11–#23, #25, #26.

### v0.3: categories, workbench filters & math trust (Jan – Mar 2027)

- **FBA-36a** — Dynamic discretionary categories + fixed category totals.
- **FBA-36b** — Fixed-category guardrail (warn before moving fixed bills to discretionary).
- **Transactions filters & scoped list** — Default month/date scope, account, bucket, kind filters, and paging.
- **Refund / return / reimbursement netting** — Net category refunds against spend; suggest matches, user confirms.
- **Non-destructive CC-payment & transfer pairing** — Suggest linked legs; exclude from spend/income with user confirmation (no synthetic rows).

### v0.4: Who Spent & event tags (Mar – Apr 2027)

- **FBA-23a** — People list + per-transaction “Who Spent” tagging.
- **FBA-23b** — Person filter + By Person summaries.
- **FBA-23c** — Optional default person on categorization rules.
- **Event / trip tags with archive toggle** — Cross-category tags (e.g. trips) with totals and archive to limit sprawl.

### v0.5: Universal Bank CSV Importer & aliases (Apr – Jun 2027)

- **FBA-31** — Bank format detector + golden fixtures (e.g. `$84.19` Kroger normalization).
- **FBA-32** — Multi-bank CSV normalizer, account picker, sign rules.
- **FBA-33** — Visual column mapper (behind Advanced).
- **FBA-34** — Saved bank presets in SQLite.
- **FBA-35** — Guarded bulk copy-paste fallback.
- **Persistent merchant-name aliases** — User aliases from messy bank strings; raw text preserved for rules.

### v0.6 (optional): review workflow, baselines & polish (Jun – Jul 2027)

Starts only when Patrick picks items, one PR at a time:

- **“Reviewed” checkbox + unreviewed-only filter** for weekly check-ins.
- **Rolling 3 / 6 / 12-month category baseline** vs MTD (after refund & transfer math is clean).
- **FBA-14 backlog** — refresh-after-edit, bill sort, transaction drawer, reconciliation design, limits guidance, optional persona labels.

### Later (unscheduled — no date, no version)

- **Native macOS & iOS apps (FBA-29)** — begins with a **design/decision PR** (sync, SwiftUI vs packaged web, signing/distribution). The GitHub Pages demo covers no-install family preview until then.
- **Hosted Cloud Edition with Automatic Bank Sync (Plaid)** — optional future cloud track with encrypted multi-device sync, shared household access, and Plaid bank feeds; core app stays local-first with no bank logins.

### Standing guardrails (every build)

1. Never silently auto-drop suspected duplicate imports — surface duplicates side-by-side for review.
2. Never auto-create synthetic transfer rows — link existing rows with user confirmation.
3. Skip receipt-level Amazon / Walmart / Target auto-splitting (out of scope).
4. No AI chatbot for money totals — numbers from `getEffectiveLedger()` only.
5. No opaque automatic merchant renaming — user-owned aliases only; preserve raw bank text.
6. Keep workbench basics sharp first — search, filter, pagination, bulk edit before fancy extras.
7. No forced envelope / zero-based lock-in — flexible accrual + checking cash-flow.
8. UX first — automate cleanly where safe while honoring the guardrails above.

## License

MIT — see [LICENSE](LICENSE).
