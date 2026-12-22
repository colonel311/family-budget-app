# Leak Check — Local-first household budget (v0.1)

Open-source, local-first web app for sole earners who want **fast assurance against silent spending leaks** — without manual receipt logging, bank logins, or envelope-budget guilt.

**Stack:** Next.js (App Router) · TypeScript · SQLite (Drizzle ORM) · Tailwind CSS · Recharts & d3-sankey

## Quick start

```bash
npm install
npm run db:seed
npm run dev
```

If the dev app shows `Cannot find module './NNN.js'`, stop the server, run `rm -rf .next`, then `npm run dev` again (stale webpack cache after big changes).

Open [http://localhost:3000](http://localhost:3000). The seeded **12-month sole-earner household** (2025) is ready immediately — no external services.

Other commands:

- `npm test` — ledger invariants (master immutability, splits, accrual exclusions, reconciliation)
- `npm run db:migrate` — apply schema to `./data/budget.db`
- `npm run build` / `npm start` — production build

## What v0.1 includes

| In scope | Out of scope (v0.1) |
|----------|---------------------|
| SQLite ledger + CSV import | Plaid / live banks |
| Immutable master + override layer | Auth / multi-user |
| Accrual spend **and** checking cash-flow lanes | Investments / net worth |
| MTD leak-check home + YTD Sankey & trends | Bill pay / money movement |
| Rules, splits, sinking funds, recurring bills | |

## Architecture

```mermaid
flowchart LR
  CSV[CSV import] --> Master[(master_transactions)]
  Master --> Ledger[effective ledger query]
  Rules[categorization_rules] --> Ledger
  Overrides[transaction_overrides] --> Ledger
  Splits[transaction_splits] --> Ledger
  Ledger --> MTD[MTD leak check]
  Ledger --> YTD[YTD Sankey and trends]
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

1. **MTD Leak Check** (`/`) — status summary, projected month-end net cash, variable bucket bars (click for transaction drawer), recurring bills, sinking funds, one-offs.
2. **YTD Big Picture** (`/ytd`) — Sankey (click category nodes for merchant breakdown), monthly checking cash trend vs. target.
3. **Transactions** (`/transactions`) — search/filter, inline overrides, rules from merchant, reset to master (master values shown).
4. **Import** (`/import`) — tabbed intake: **bulk** CSV (dry-run + commit), **single** manual transaction, **loans** setup form. Template: `public/sample-import-template.csv`.
5. **Loans** (`/loans`) — tracking only: balances, interest to date/YTD, lifetime & payoff savings (setup lives under Import → Loans).
6. **Settings** (`/settings`) — net cash target and variable limits (bills/funds visible; extend editing in later versions).

When your real-world calendar is past the seeded data, APIs default **as-of** to the latest transaction date so the demo still populates.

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