# Ledger month boundaries & household timezone

## Household calendar day

`todayIsoDate()` and API default **as-of** dates use the household IANA timezone, not UTC. Default: `America/Indiana/Indianapolis`. Override for tests or relocation:

```bash
BUDGET_TIMEZONE=America/New_York npm run dev
```

Without this, UTC midnight advances the calendar after ~7 PM Eastern.

## Historical month views

`buildMtdSnapshot(year, month, asOf)` clamps evaluation to the selected month:

- Ledger window ends at `min(asOf, last day of month)`.
- Pace (% of month elapsed), variable-bucket health, and recurring-bill due/overdue status use that **in-month** date — not today's day-of-month when `asOf` falls in a later month.

Recurring bills treat Saturday/Sunday due days as Monday, and utility bills get five extra grace days in Jan–Mar, Jun–Aug, and Nov–Dec. The MTD **Needs attention** strip lists uncategorized imports, bill price creep (>5% over expected), and missed bills after that grace window.

`/api/mtd` accepts optional `year`, `month`, and `asOf` query params (month switcher builds on the same API).

## Sinking funds — calendar year only

`reservedYtdCents` on the MTD dashboard is `monthlyReserveCents × month` within the **selected calendar year**. Accrued reserves from December do not roll into January automatically; treat year boundaries as a fresh accrual schedule unless you add manual adjustments.

## Demo data: Auto Insurance bucket

The seed demo uses the **Auto Insurance** bucket for both:

- A recurring bill (State Farm, due the 2nd), and
- A sinking fund with the same monthly reserve.

One payment line can satisfy the bill checklist and count toward sinking-fund cash paid. In production, use separate buckets when bill pay and sinking contributions should be tracked independently.