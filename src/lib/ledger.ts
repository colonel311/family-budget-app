import { and, eq, gte, lte } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  budgetSettings,
  categoryLimits,
  masterTransactions,
  recurringBills,
  sinkingFunds,
  transactionOverrides,
  transactionSplits,
  type TransactionKind,
} from "@/db/schema";
import { isCashAccount, loadAccountTypeIndex } from "@/lib/accounts";
import { resolveClassification } from "@/lib/categorize";
import { loadRuleRows } from "@/lib/categorization-rules";
import {
  daysInMonth,
  inMonth,
  monthBounds,
  monthElapsedFraction,
  mtdEffectiveAsOf,
  todayIsoDate,
} from "@/lib/dates";
import {
  buildBucketSpendClassContext,
  isClassifiableExpense,
  resolveTransactionSpendClass,
  spendClassLabel,
  type SpendClass,
} from "@/lib/spend-class";
import {
  buildMtdNeedsAttention,
  type MtdAttentionItem,
} from "@/lib/mtd-needs-attention";
import { recurringBillDueStatus } from "@/lib/mtd-bill-due";

export type { SpendClass } from "@/lib/spend-class";

export type EffectiveLine = {
  masterId: string;
  splitId: number | null;
  date: string;
  account: string;
  merchantRaw: string;
  descriptionRaw: string;
  merchantDisplay: string;
  amountUsdCents: number;
  bucket: string;
  kind: TransactionKind;
  oneOff: boolean;
  excluded: boolean;
  notes: string | null;
  hasOverride: boolean;
  hasSplits: boolean;
  source: string;
  sourceId: string;
  /** Fixed vs variable for expense lines; null when not classifiable (income, transfers, etc.). */
  spendClass: SpendClass | null;
};

export type LedgerFilters = {
  startDate?: string;
  endDate?: string;
  account?: string;
  bucket?: string;
  kind?: TransactionKind;
  spendClass?: SpendClass;
  uncategorizedOnly?: boolean;
  overriddenOnly?: boolean;
  oneOffOnly?: boolean;
  search?: string;
};

export function getEffectiveLedger(
  filters: LedgerFilters = {}
): EffectiveLine[] {
  const db = getDb();
  const rules = loadRuleRows();

  let q = db.select().from(masterTransactions);
  const conditions = [];
  if (filters.startDate) {
    conditions.push(gte(masterTransactions.date, filters.startDate));
  }
  if (filters.endDate) {
    conditions.push(lte(masterTransactions.date, filters.endDate));
  }
  if (filters.account) {
    conditions.push(eq(masterTransactions.account, filters.account));
  }
  if (conditions.length) {
    q = q.where(and(...conditions)) as typeof q;
  }
  const masters = q.all();

  const overrides = db.select().from(transactionOverrides).all();
  const overrideByMaster = new Map(
    overrides.map((o) => [o.masterTransactionId, o])
  );

  const splits = db.select().from(transactionSplits).all();
  const splitsByMaster = new Map<string, typeof splits>();
  for (const s of splits) {
    const list = splitsByMaster.get(s.masterTransactionId) ?? [];
    list.push(s);
    splitsByMaster.set(s.masterTransactionId, list);
  }

  const spendCtx = buildBucketSpendClassContext();
  const accountTypes = loadAccountTypeIndex();
  const lines: EffectiveLine[] = [];

  const attachSpendClass = (
    partial: Omit<EffectiveLine, "spendClass"> & {
      spendClassOverride?: SpendClass | null;
    }
  ): EffectiveLine => {
    const { spendClassOverride, ...rest } = partial;
    return {
      ...rest,
      spendClass: resolveTransactionSpendClass(
        {
          bucket: rest.bucket,
          kind: rest.kind,
          amountUsdCents: rest.amountUsdCents,
          excluded: rest.excluded,
          spendClassOverride,
        },
        spendCtx
      ),
    };
  };

  for (const m of masters) {
    const ov = overrideByMaster.get(m.id);
    const masterSplits = splitsByMaster.get(m.id) ?? [];
    const hasSplits = masterSplits.length > 0;
    const hasOverride = Boolean(
      ov &&
        (ov.bucket ||
          ov.kind ||
          ov.merchantDisplay ||
          ov.oneOff ||
          ov.spendClass ||
          ov.notes ||
          ov.excluded)
    );

    if (ov?.excluded) {
      lines.push(
        attachSpendClass({
          masterId: m.id,
          splitId: null,
          date: m.date,
          account: m.account,
          merchantRaw: m.merchantRaw,
          descriptionRaw: m.descriptionRaw,
          merchantDisplay:
            ov.merchantDisplay ?? m.merchantRaw,
          amountUsdCents: m.amountUsdCents,
          bucket: ov.bucket ?? "Excluded",
          kind: ov.kind ?? "expense",
          oneOff: ov.oneOff,
          excluded: true,
          notes: ov.notes,
          hasOverride,
          hasSplits,
          source: m.source,
          sourceId: m.sourceId,
          spendClassOverride: ov.spendClass,
        })
      );
      continue;
    }

    if (hasSplits) {
      for (const sp of masterSplits) {
        lines.push(
          attachSpendClass({
            masterId: m.id,
            splitId: sp.id,
            date: m.date,
            account: m.account,
            merchantRaw: m.merchantRaw,
            descriptionRaw: m.descriptionRaw,
            merchantDisplay:
              ov?.merchantDisplay ?? m.merchantRaw,
            amountUsdCents: sp.amountUsdCents,
            bucket: sp.bucket,
            kind: sp.kind,
            oneOff: ov?.oneOff ?? false,
            excluded: false,
            notes: sp.notes ?? ov?.notes ?? null,
            hasOverride,
            hasSplits: true,
            source: m.source,
            sourceId: m.sourceId,
            spendClassOverride: ov?.spendClass,
          })
        );
      }
      continue;
    }

    const base = resolveClassification(
      {
        merchantRaw: m.merchantRaw,
        descriptionRaw: m.descriptionRaw,
        account: m.account,
        amountUsdCents: m.amountUsdCents,
      },
      rules,
      accountTypes
    );

    const bucket = ov?.bucket ?? base.bucket;
    const kind = ov?.kind ?? base.kind;

    lines.push(
      attachSpendClass({
        masterId: m.id,
        splitId: null,
        date: m.date,
        account: m.account,
        merchantRaw: m.merchantRaw,
        descriptionRaw: m.descriptionRaw,
        merchantDisplay: ov?.merchantDisplay ?? m.merchantRaw,
        amountUsdCents: m.amountUsdCents,
        bucket,
        kind,
        oneOff: ov?.oneOff ?? false,
        excluded: false,
        notes: ov?.notes ?? null,
        hasOverride,
        hasSplits: false,
        source: m.source,
        sourceId: m.sourceId,
        spendClassOverride: ov?.spendClass,
      })
    );
  }

  let filtered = lines;
  if (filters.bucket) {
    filtered = filtered.filter((l) => l.bucket === filters.bucket);
  }
  if (filters.kind) {
    filtered = filtered.filter((l) => l.kind === filters.kind);
  }
  if (filters.spendClass) {
    filtered = filtered.filter((l) => l.spendClass === filters.spendClass);
  }
  if (filters.uncategorizedOnly) {
    filtered = filtered.filter((l) => l.bucket === "Uncategorized");
  }
  if (filters.overriddenOnly) {
    filtered = filtered.filter((l) => l.hasOverride || l.hasSplits);
  }
  if (filters.oneOffOnly) {
    filtered = filtered.filter((l) => l.oneOff);
  }
  if (filters.search) {
    const s = filters.search.toLowerCase();
    filtered = filtered.filter(
      (l) =>
        l.merchantDisplay.toLowerCase().includes(s) ||
        l.merchantRaw.toLowerCase().includes(s) ||
        l.descriptionRaw.toLowerCase().includes(s) ||
        (l.notes?.toLowerCase().includes(s) ?? false)
    );
  }

  filtered.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return a.masterId.localeCompare(b.masterId);
  });

  return filtered;
}

export function sumCents(lines: EffectiveLine[], predicate?: (l: EffectiveLine) => boolean): number {
  return lines
    .filter((l) => !l.excluded)
    .filter((l) => predicate?.(l) ?? true)
    .reduce((acc, l) => acc + l.amountUsdCents, 0);
}

/** Accrual spend: expenses & refund offsets (negative amounts), excluding transfers/cc/income */
export function accrualSpendCents(lines: EffectiveLine[]): number {
  return sumCents(lines, (l) => {
    if (l.kind === "transfer" || l.kind === "cc_payment" || l.kind === "income") {
      return false;
    }
    if (l.kind === "expense") return l.amountUsdCents < 0;
    if (l.kind === "refund_offset") return true;
    return false;
  });
}

/** Operating expenses for variable buckets (abs of negative spend) */
export function bucketSpendCents(lines: EffectiveLine[], bucket: string): number {
  const spent = sumCents(
    lines.filter((l) => l.bucket === bucket),
    (l) => l.kind === "expense" && l.amountUsdCents < 0
  );
  return Math.abs(spent);
}

/** Sum abs expense cents for lines tagged with a spend class (fixed vs variable). */
export function spendClassTotalCents(
  lines: EffectiveLine[],
  spendClass: SpendClass
): number {
  return Math.abs(
    sumCents(lines, (l) => l.spendClass === spendClass && isClassifiableExpense(l))
  );
}

/** Cash flow on cash accounts only */
export function cashAccountFlowCents(lines: EffectiveLine[]): number {
  const accountTypes = loadAccountTypeIndex();
  return sumCents(lines, (l) => isCashAccount(l.account, accountTypes));
}

export function isOnPace(
  spentCents: number,
  limitCents: number,
  monthDate: string,
  asOf: string = todayIsoDate()
): boolean {
  if (limitCents <= 0) return true;
  const elapsed = monthElapsedFraction(monthDate, asOf);
  const paceBudget = Math.round(limitCents * elapsed);
  return spentCents <= paceBudget && spentCents <= limitCents;
}

export function bucketHealth(
  spentCents: number,
  limitCents: number,
  monthDate: string,
  asOf: string = todayIsoDate()
): "green" | "red" {
  if (limitCents <= 0) return "green";
  if (spentCents > limitCents) return "red";
  return isOnPace(spentCents, limitCents, monthDate, asOf) ? "green" : "red";
}

export function getBudgetSettings() {
  const db = getDb();
  return db.select().from(budgetSettings).get();
}

export function getCategoryLimits() {
  return getDb().select().from(categoryLimits).all();
}

export function getRecurringBills() {
  return getDb().select().from(recurringBills).all();
}

export function getSinkingFunds() {
  return getDb().select().from(sinkingFunds).all();
}

const BILL_PAYMENT_AMOUNT_LOW = 0.75;
const BILL_PAYMENT_AMOUNT_HIGH = 1.25;
const BILL_PAID_THRESHOLD = 0.9;

/**
 * Sum committed expense lines that look like this bill's payment (not whole-bucket totals).
 * Requires fixed spend class, non–one-off, and amount within 75–125% of expected.
 */
export function recurringBillPaidCents(
  lines: EffectiveLine[],
  bucket: string,
  expectedAmountCents: number
): number {
  if (expectedAmountCents <= 0) return 0;
  const lo = Math.round(expectedAmountCents * BILL_PAYMENT_AMOUNT_LOW);
  const hi = Math.round(expectedAmountCents * BILL_PAYMENT_AMOUNT_HIGH);
  return Math.abs(
    sumCents(lines, (l) => {
      if (
        l.bucket !== bucket ||
        l.kind !== "expense" ||
        l.amountUsdCents >= 0 ||
        l.spendClass !== "fixed" ||
        l.oneOff
      ) {
        return false;
      }
      const abs = Math.abs(l.amountUsdCents);
      return abs >= lo && abs <= hi;
    })
  );
}

export type MtdSnapshot = {
  asOf: string;
  year: number;
  month: number;
  monthlyNetCashTargetCents: number;
  mtdCashFlowCents: number;
  projectedMonthEndCashCents: number;
  cashHealth: "green" | "red";
  fixedSpendMtdCents: number;
  variableSpendMtdCents: number;
  variableBuckets: {
    bucket: string;
    limitCents: number;
    spentCents: number;
    pctUsed: number;
    pctElapsed: number;
    health: "green" | "red";
    spendClass: SpendClass;
  }[];
  recurringBills: {
    id: number;
    name: string;
    bucket: string;
    expectedAmountCents: number;
    expectedDayOfMonth: number;
    status: "paid" | "pending" | "overdue";
    paidCents: number;
  }[];
  sinkingFunds: {
    id: number;
    name: string;
    bucket: string;
    monthlyReserveCents: number;
    reservedYtdCents: number;
    cashPaidMtdCents: number;
    health: "green" | "red";
  }[];
  oneOffs: EffectiveLine[];
  needsAttention: MtdAttentionItem[];
  overallHealth: "green" | "red";
};

export function buildMtdSnapshot(
  year: number,
  month: number,
  asOf: string = todayIsoDate()
): MtdSnapshot {
  const { start } = monthBounds(year, month);
  const { ledgerEndDate, paceAsOf } = mtdEffectiveAsOf(year, month, asOf);

  const lines = getEffectiveLedger({ startDate: start, endDate: ledgerEndDate });
  const settings = getBudgetSettings();
  const target = settings?.monthlyNetCashTargetCents ?? 0;

  const mtdCash = cashAccountFlowCents(lines);
  const elapsed = monthElapsedFraction(start, paceAsOf);
  const projected =
    elapsed > 0 ? Math.round(mtdCash / elapsed) : mtdCash;

  const cashHealth: "green" | "red" =
    projected >= target ? "green" : "red";

  const limits = getCategoryLimits();
  const pctElapsed = elapsed * 100;
  const variableBucketLimits = limits.filter(
    (lim) => (lim.spendClass ?? "variable") === "variable"
  );
  const variableBuckets = variableBucketLimits.map((lim) => {
    const spent = bucketSpendCents(lines, lim.bucket);
    const pctUsed = lim.monthlyLimitCents
      ? (spent / lim.monthlyLimitCents) * 100
      : 0;
    return {
      bucket: lim.bucket,
      limitCents: lim.monthlyLimitCents,
      spentCents: spent,
      pctUsed,
      pctElapsed,
      health: bucketHealth(
        spent,
        lim.monthlyLimitCents,
        start,
        paceAsOf
      ),
      spendClass: "variable" as const,
    };
  });

  const fixedSpendMtdCents = spendClassTotalCents(lines, "fixed");
  const variableSpendMtdCents = spendClassTotalCents(lines, "variable");

  const bills = getRecurringBills();
  const recurringBillRows = bills.map((bill) => {
    const paid = recurringBillPaidCents(
      lines,
      bill.bucket,
      bill.expectedAmountCents
    );
    const status = recurringBillDueStatus(
      year,
      month,
      bill,
      paceAsOf,
      paid,
      BILL_PAID_THRESHOLD
    );
    return {
      id: bill.id,
      name: bill.name,
      bucket: bill.bucket,
      expectedAmountCents: bill.expectedAmountCents,
      expectedDayOfMonth: bill.expectedDayOfMonth,
      status,
      paidCents: paid,
    };
  });

  const funds = getSinkingFunds();
  const sinkingRows = funds.map((fund) => {
    // Calendar-year YTD accrual only — prior-year reserves are not carried forward (see docs/ledger-month-math.md).
    const monthsElapsed = month;
    const reservedYtd = fund.monthlyReserveCents * monthsElapsed;
    const cashPaidMtd = Math.abs(
      sumCents(
        lines.filter((l) => l.bucket === fund.bucket),
        (l) => l.kind === "expense" && l.amountUsdCents < 0
      )
    );
    const health: "green" | "red" =
      cashPaidMtd <= reservedYtd + fund.monthlyReserveCents
        ? "green"
        : "red";
    return {
      id: fund.id,
      name: fund.name,
      bucket: fund.bucket,
      monthlyReserveCents: fund.monthlyReserveCents,
      reservedYtdCents: reservedYtd,
      cashPaidMtdCents: cashPaidMtd,
      health,
    };
  });

  const oneOffs = lines.filter((l) => l.oneOff);

  const needsAttention = buildMtdNeedsAttention({
    year,
    month,
    asOf: paceAsOf,
    monthStart: start,
    ledgerEndDate,
    lines,
    recurringBills: bills,
    paidThresholdFraction: BILL_PAID_THRESHOLD,
  });

  const anyRed =
    cashHealth === "red" ||
    variableBuckets.some((b) => b.health === "red") ||
    recurringBillRows.some((b) => b.status === "overdue") ||
    sinkingRows.some((s) => s.health === "red");

  return {
    asOf: paceAsOf,
    year,
    month,
    monthlyNetCashTargetCents: target,
    mtdCashFlowCents: mtdCash,
    projectedMonthEndCashCents: projected,
    cashHealth,
    fixedSpendMtdCents,
    variableSpendMtdCents,
    variableBuckets,
    recurringBills: recurringBillRows,
    sinkingFunds: sinkingRows,
    oneOffs,
    needsAttention,
    overallHealth: anyRed ? "red" : "green",
  };
}

export type YtdSankeyNode = {
  id: string;
  label: string;
  valueCents: number;
};

export type YtdSankeyLink = {
  source: string;
  target: string;
  valueCents: number;
};

export type YtdSnapshot = {
  year: number;
  incomeCents: number;
  sankeyNodes: YtdSankeyNode[];
  sankeyLinks: YtdSankeyLink[];
  monthlyCashTrend: {
    month: number;
    inflowCents: number;
    outflowCents: number;
    netCents: number;
    targetCents: number;
  }[];
  operatingSurplusCents: number;
};

export function buildYtdSnapshot(
  year: number,
  asOf: string = todayIsoDate()
): YtdSnapshot {
  const start = `${year}-01-01`;
  const lines = getEffectiveLedger({ startDate: start, endDate: asOf });
  const settings = getBudgetSettings();
  const target = settings?.monthlyNetCashTargetCents ?? 0;
  const accountTypes = loadAccountTypeIndex();

  const incomeCents = Math.abs(
    sumCents(lines, (l) => l.kind === "income" && l.amountUsdCents > 0)
  );

  const spendCtx = buildBucketSpendClassContext();

  let fixedCents = 0;
  let variableCents = 0;
  let oneOffCents = 0;

  const bucketTotals = new Map<string, number>();

  for (const l of lines) {
    if (!isClassifiableExpense(l)) continue;
    const abs = Math.abs(l.amountUsdCents);
    bucketTotals.set(l.bucket, (bucketTotals.get(l.bucket) ?? 0) + abs);

    if (l.oneOff) {
      oneOffCents += abs;
    } else if (l.spendClass === "fixed") {
      fixedCents += abs;
    } else if (l.spendClass === "variable") {
      variableCents += abs;
    }
  }

  const totalSpend = fixedCents + variableCents + oneOffCents;
  const operatingSurplusCents = incomeCents - totalSpend;

  const sankeyNodes: YtdSankeyNode[] = [
    { id: "income", label: "Income", valueCents: incomeCents },
    { id: "fixed", label: spendClassLabel("fixed"), valueCents: fixedCents },
    { id: "variable", label: spendClassLabel("variable"), valueCents: variableCents },
    { id: "one_off", label: "One-offs", valueCents: oneOffCents },
    {
      id: "surplus",
      label: "Operating surplus",
      valueCents: Math.max(0, operatingSurplusCents),
    },
  ];

  const sankeyLinks: YtdSankeyLink[] = [
    { source: "income", target: "fixed", valueCents: fixedCents },
    { source: "income", target: "variable", valueCents: variableCents },
    { source: "income", target: "one_off", valueCents: oneOffCents },
    {
      source: "income",
      target: "surplus",
      valueCents: Math.max(0, operatingSurplusCents),
    },
  ];

  for (const [bucket, cents] of bucketTotals) {
    const id = `bucket:${bucket}`;
    sankeyNodes.push({ id, label: bucket, valueCents: cents });
    const bucketClass =
      resolveTransactionSpendClass(
        {
          bucket,
          kind: "expense",
          amountUsdCents: -1,
          excluded: false,
        },
        spendCtx
      ) ?? "variable";
    const parent: "fixed" | "variable" = bucketClass;
    const oneOffShare = lines
      .filter(
        (l) =>
          l.bucket === bucket &&
          l.oneOff &&
          l.kind === "expense" &&
          l.amountUsdCents < 0
      )
      .reduce((a, l) => a + Math.abs(l.amountUsdCents), 0);
    const regular = cents - oneOffShare;
    if (regular > 0) {
      sankeyLinks.push({ source: parent, target: id, valueCents: regular });
    }
    if (oneOffShare > 0) {
      sankeyLinks.push({
        source: "one_off",
        target: id,
        valueCents: oneOffShare,
      });
    }
  }

  const monthlyCashTrend = [];
  for (let m = 1; m <= 12; m++) {
    const mStart = `${year}-${String(m).padStart(2, "0")}-01`;
    const dim = daysInMonth(year, m);
    const mEnd = `${year}-${String(m).padStart(2, "0")}-${dim}`;
    const monthEnd = asOf < mEnd ? asOf : mEnd;
    if (monthEnd < mStart) {
      monthlyCashTrend.push({
        month: m,
        inflowCents: 0,
        outflowCents: 0,
        netCents: 0,
        targetCents: target,
      });
      continue;
    }
    const monthLines = lines.filter((l) => inMonth(l.date, year, m));
    const cashLines = monthLines.filter((l) =>
      isCashAccount(l.account, accountTypes)
    );
    const inflow = sumCents(cashLines, (l) => l.amountUsdCents > 0);
    const outflow = Math.abs(
      sumCents(cashLines, (l) => l.amountUsdCents < 0)
    );
    monthlyCashTrend.push({
      month: m,
      inflowCents: inflow,
      outflowCents: outflow,
      netCents: inflow - outflow,
      targetCents: target,
    });
  }

  return {
    year,
    incomeCents,
    sankeyNodes,
    sankeyLinks,
    monthlyCashTrend,
    operatingSurplusCents,
  };
}

export function merchantBreakdownYtd(
  year: number,
  bucket: string,
  asOf: string = todayIsoDate()
) {
  const start = `${year}-01-01`;
  const lines = getEffectiveLedger({ startDate: start, endDate: asOf });
  const filtered = lines.filter(
    (l) =>
      l.bucket === bucket &&
      !l.excluded &&
      l.kind === "expense" &&
      l.amountUsdCents < 0
  );
  const total = filtered.reduce(
    (a, l) => a + Math.abs(l.amountUsdCents),
    0
  );
  const byMerchant = new Map<
    string,
    { count: number; totalCents: number }
  >();
  for (const l of filtered) {
    const key = l.merchantDisplay;
    const cur = byMerchant.get(key) ?? { count: 0, totalCents: 0 };
    cur.count += 1;
    cur.totalCents += Math.abs(l.amountUsdCents);
    byMerchant.set(key, cur);
  }
  const rows = [...byMerchant.entries()]
    .map(([merchant, stats]) => ({
      merchant,
      count: stats.count,
      totalCents: stats.totalCents,
      pctOfBucket: total ? (stats.totalCents / total) * 100 : 0,
    }))
    .sort((a, b) => b.totalCents - a.totalCents);
  return { bucket, totalCents: total, merchants: rows };
}

export function reconcileTotals(
  year: number,
  month: number,
  asOf: string = todayIsoDate()
): { mtdLedgerSpend: number; mtdBucketSum: number; match: boolean } {
  const snap = buildMtdSnapshot(year, month, asOf);
  const { start } = monthBounds(year, month);
  const { ledgerEndDate } = mtdEffectiveAsOf(year, month, asOf);
  const lines = getEffectiveLedger({ startDate: start, endDate: ledgerEndDate });
  const mtdLedgerSpend = Math.abs(accrualSpendCents(lines));
  const mtdBucketSum = snap.variableBuckets.reduce(
    (a, b) => a + b.spentCents,
    0
  );
  return {
    mtdLedgerSpend,
    mtdBucketSum,
    match: mtdBucketSum <= mtdLedgerSpend + 1,
  };
}