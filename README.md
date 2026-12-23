# Budget — Local-first household P&L & cash flow (v0.1)

Open-source, local-first web app for sole earners who want a clear household **P&L, cash flow, and loans** picture — without manual receipt logging, bank logins, or envelope-budget guilt. It also helps spot silent overspending and unplanned spend.

**Stack:** Next.js (App Router) · TypeScript · SQLite (Drizzle ORM) · Tailwind CSS · Recharts & d3-sankey

## Visual tour (seeded demo)

Screenshots below use `npm run db:seed` sample data — your import will look similar once populated.

| | |
|:---:|:---:|
| **MTD Actuals** — month-to-date buckets, bills, sinking funds | **YTD Cash & P&L** — Sankey + cash trend |
| ![MTD actuals home](docs/screenshots/mtd-leak-check.png) | ![YTD cash and P&L dashboard](docs/screenshots/ytd-sankey.png) |
| **Transactions** — search, overrides, rules | **Import** — CSV, single row, loans |
| ![Transactions workbench](docs/screenshots/transactions.png) | ![Import intake](docs/screenshots/import.png) |
| **Loans** — balances & payoff math | **Settings** — backup / restore GUI |
| ![Loans tracking](docs/screenshots/loans.png) | ![Settings backups panel](docs/screenshots/settings-backups.png) |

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

Other commands:

- **Settings → Your data & backups** — save, download, list, and restore (no terminal)
- `npm run db:backup` — same as “Save backup now” from the command line
- `npm test` — ledger invariants (master immutability, splits, accrual exclusions, reconciliation)
- `npm run db:migrate` — apply schema to `./data/budget.db`
- `npm run build` / `npm start` — production build

## What v0.1 includes

| In scope | Out of scope (v0.1) |
|----------|---------------------|
| SQLite ledger + CSV import | Plaid / live banks |
| Immutable master + override layer | Auth / multi-user |
| Accrual spend **and** checking cash-flow lanes | Investments / net worth |
| MTD actuals home + YTD cash, P&L, Sankey & trends | Bill pay / money movement |
| Rules, splits, sinking funds, recurring bills | |

## Architecture

```mermaid
flowchart LR
  CSV[CSV import] --> Master[(master_transactions)]
  Master --> Ledger[effective ledger query]
  Rules[categorization_rules] --> Ledger
  Overrides[transaction_overrides] --> Ledger
  Splits[transaction_splits] --> Ledger
  Ledger --> MTD[MTD actuals]
  Ledger --> YTD[YTD cash and P&L]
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
- **`budget_settings`**, **`category_limits`**, **`recurring_bills`**, **`sinking_funds`** — targets and checklists.

All dashboards and drill-downs call the same **`getEffectiveLedger()`** path in `src/lib/ledger.ts` so numbers tie out.

### Health UX

Binary **green / red** only — on pace vs. monthly limits (spend % vs. month elapsed), cash projection vs. target, bills hit or overdue, sinking-fund coverage.

## App tour (seeded demo)

1. **MTD Actuals** (`/`) — status summary, projected month-end net cash, variable bucket bars (click for transaction drawer), recurring bills, sinking funds, one-offs.
2. **YTD Cash & P&L** (`/ytd`) — Sankey (click category nodes for merchant breakdown), monthly checking cash trend vs. target.
3. **Transactions** (`/transactions`) — search/filter, inline overrides, rules from merchant, reset to master (master values shown).
4. **Import** (`/import`) — tabbed intake: **bulk** CSV (dry-run + commit), **single** manual transaction, **loans** setup form. Template: `public/sample-import-template.csv`.
5. **Loans** (`/loans`) — tracking only: balances, interest to date/YTD, lifetime & payoff savings (setup lives under Import → Loans).
6. **Settings** (`/settings`) — net cash target, variable limits, and **backup / restore** for `budget.db`.

When your real-world calendar is past the seeded data, APIs default **as-of** to the latest transaction date so the demo still populates.

## Your data & backups

This budget app is **local-first**: your budget lives in a single **SQLite** file on your machine (a compact database format, like a spreadsheet file the app reads and writes). Nothing is uploaded to our servers, and your live database is **not** stored in Git.

| Item | Location |
|------|-----------|
| **Database** | `data/budget.db` (default) |
| **Backups** | `data/backups/budget-<timestamp>.db` |
| **Custom path** | `DATABASE_URL=/path/to/my.db npm run dev` |

### What is stored

Transactions (master + overrides), categorization rules, loans, budget targets, recurring bills, and sinking funds — everything you need to resume exactly where you left off.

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

`npm test` verifies:

1. Master rows unchanged after overrides / resets  
2. Split sums must match master amounts  
3. Transfers and CC payoffs excluded from accrual spend math  
4. MTD bucket totals reconcile with the ledger  

## License

MIT — see [LICENSE](LICENSE).