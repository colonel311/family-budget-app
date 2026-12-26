import type { TransactionKind } from "@/db/schema";
import {
  buildAccountTypeIndex,
  isCashAccount,
  type AccountTypeIndex,
} from "@/lib/accounts-index";
import type { BudgetTables } from "@/lib/budget-tables";
import { resolveClassification, type RuleRow } from "@/lib/categorize";
import {
  daysInMonth,
  inMonth,
  monthBounds,
  monthElapsedFraction,
  mtdEffectiveAsOf,
  todayIsoDate,
} from "@/lib/dates";
import {
  buildBucketSpendClassContextFromRows,
  isClassifiableExpense,
  resolveTransactionSpendClass,
  spendClassLabel,
  type SpendClass,
} from "@/lib/spend-class-compute";
import {
  buildEffectiveCategoryLimits,
  expectedCommittedBucketCents,
  filterLimitsBySpendClass,
} from "@/lib/category-limits-compute";
import {
  buildMtdNeedsAttention,
  type MtdAttentionItem,
} from "@/lib/mtd-needs-attention";
import { recurringBillDueStatus } from "@/lib/mtd-bill-due";
import {
  buildRefundNetContext,
  type RefundNetContext,
} from "@/lib/refund-net-proposals-compute";

export type { SpendClass } from "@/lib/spend-class-compute";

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

function loadRules(tables: BudgetTables): RuleRow[] {
  return [...tables.rules]
    .sort((a, b) => a.priority - b.priority || a.id - b.id)
    .map((r) => ({
      pattern: r.pattern,
      matchField: r.matchField,
      bucket: r.bucket,
      kind: r.kind,
      priority: r.priority,
    }));
}

export function getEffectiveLedgerFromTables(
  tables: BudgetTables,
  filters: LedgerFilters = {}
): EffectiveLine[] {
  const rules = loadRules(tables);

  const masters = tables.masters.filter((m) => {
    if (filters.startDate && m.date < filters.startDate) return false;
    if (filters.endDate && m.date > filters.endDate) return false;
    if (filters.account && m.account !== filters.account) return false;
    return true;
  });

  const overrideByMaster = new Map(
    tables.overrides.map((o) => [o.masterTransactionId, o])
  );

  const splitsByMaster = new Map<string, typeof tables.splits>();
  for (const s of tables.splits) {
    const list = splitsByMaster.get(s.masterTransactionId) ?? [];
    list.push(s);
    splitsByMaster.set(s.masterTransactionId, list);
  }

  const spendCtx = buildBucketSpendClassContextFromRows(tables);
  const accountTypes = buildAccountTypeIndex(tables.accounts);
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

/** Operating expenses for variable buckets (abs of negative spend), net of confirmed refunds */
export function bucketSpendCents(
  lines: EffectiveLine[],
  bucket: string,
  refundNet?: RefundNetContext
): number {
  const spent = sumCents(
    lines.filter((l) => l.bucket === bucket),
    (l) => l.kind === "expense" && l.amountUsdCents < 0
  );
  const gross = Math.abs(spent);
  const credit = refundNet?.creditsByBucket.get(bucket) ?? 0;
  return Math.max(0, gross - credit);
}

/** Sum abs expense cents for lines tagged with a spend class (fixed vs variable). */
export function spendClassTotalCents(
  lines: EffectiveLine[],
  spendClass: SpendClass,
  refundNet?: RefundNetContext
): number {
  const gross = Math.abs(
    sumCents(lines, (l) => l.spendClass === spendClass && isClassifiableExpense(l))
  );
  const credit = refundNet?.creditsBySpendClass.get(spendClass) ?? 0;
  return Math.max(0, gross - credit);
}

/** Cash flow on cash accounts only */
export function cashAccountFlowCents(
  lines: EffectiveLine[],
  accountTypes: AccountTypeIndex
): number {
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
  fixedBuckets: {
    bucket: string;
    expectedCents: number;
    spentCents: number;
    pctUsed: number;
    health: "green" | "red";
    spendClass: SpendClass;
  }[];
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

export function refundNetContextForTables(
  tables: BudgetTables,
  lines: EffectiveLine[]
): RefundNetContext {
  return buildRefundNetContext(lines, tables.refundNetLinks ?? []);
}

export function buildMtdSnapshotFromTables(
  tables: BudgetTables,
  year: number,
  month: number,
  asOf: string = todayIsoDate()
): MtdSnapshot {
  const { start } = monthBounds(year, month);
  const { ledgerEndDate, paceAsOf } = mtdEffectiveAsOf(year, month, asOf);

  const lines = getEffectiveLedgerFromTables(tables, {
    startDate: start,
    endDate: ledgerEndDate,
  });
  const refundNet = refundNetContextForTables(tables, lines);
  const settings = tables.settings;
  const target = settings?.monthlyNetCashTargetCents ?? 0;

  const accountTypes = buildAccountTypeIndex(tables.accounts);
  const mtdCash = cashAccountFlowCents(lines, accountTypes);
  const elapsed = monthElapsedFraction(start, paceAsOf);
  const projected =
    elapsed > 0 ? Math.round(mtdCash / elapsed) : mtdCash;

  const cashHealth: "green" | "red" =
    projected >= target ? "green" : "red";

  const effectiveLimits = buildEffectiveCategoryLimits(tables);
  const pctElapsed = elapsed * 100;
  const variableBucketLimits = filterLimitsBySpendClass(
    effectiveLimits,
    "variable"
  );
  const variableBuckets = variableBucketLimits
    .filter(
      (lim) =>
        lim.monthlyLimitCents > 0 ||
        bucketSpendCents(lines, lim.bucket, refundNet) > 0
    )
    .map((lim) => {
      const spent = bucketSpendCents(lines, lim.bucket, refundNet);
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

  const fixedBucketLimits = filterLimitsBySpendClass(
    effectiveLimits,
    "fixed"
  );
  const fixedBuckets = fixedBucketLimits
    .filter((lim) => {
      const spent = bucketSpendCents(lines, lim.bucket, refundNet);
      const expected = expectedCommittedBucketCents(
        tables,
        lim.bucket,
        effectiveLimits
      );
      return spent > 0 || expected > 0;
    })
    .map((lim) => {
      const spent = bucketSpendCents(lines, lim.bucket, refundNet);
      const expected = expectedCommittedBucketCents(
        tables,
        lim.bucket,
        effectiveLimits
      );
      const pctUsed = expected ? (spent / expected) * 100 : 0;
      const health: "green" | "red" =
        expected === 0 || spent <= expected ? "green" : "red";
      return {
        bucket: lim.bucket,
        expectedCents: expected,
        spentCents: spent,
        pctUsed,
        health,
        spendClass: "fixed" as const,
      };
    });

  const fixedSpendMtdCents = spendClassTotalCents(lines, "fixed", refundNet);
  const variableSpendMtdCents = spendClassTotalCents(
    lines,
    "variable",
    refundNet
  );

  const bills = tables.recurringBills;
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

  const funds = tables.sinkingFunds;
  const sinkingRows = funds.map((fund) => {
    // Calendar-year YTD accrual only — prior-year reserves are not carried forward (see docs/ledger-month-math.md).
    const monthsElapsed = month;
    const reservedYtd = fund.monthlyReserveCents * monthsElapsed;
    const cashPaidMtd = bucketSpendCents(lines, fund.bucket, refundNet);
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

  const unlinkedRefundMasterIds = lines
    .filter(
      (l) =>
        l.kind === "refund_offset" &&
        l.amountUsdCents > 0 &&
        !l.excluded &&
        !refundNet.linkedRefundMasterIds.has(l.masterId)
    )
    .map((l) => l.masterId);

  const needsAttention = buildMtdNeedsAttention({
    year,
    month,
    asOf: paceAsOf,
    monthStart: start,
    ledgerEndDate,
    lines,
    recurringBills: bills,
    paidThresholdFraction: BILL_PAID_THRESHOLD,
    unlinkedRefundMasterIds,
  });

  const anyRed =
    cashHealth === "red" ||
    variableBuckets.some((b) => b.health === "red") ||
    fixedBuckets.some((b) => b.health === "red") ||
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
    fixedBuckets,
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

export function buildYtdSnapshotFromTables(
  tables: BudgetTables,
  year: number,
  asOf: string = todayIsoDate()
): YtdSnapshot {
  const start = `${year}-01-01`;
  const lines = getEffectiveLedgerFromTables(tables, {
    startDate: start,
    endDate: asOf,
  });
  const refundNet = refundNetContextForTables(tables, lines);
  const settings = tables.settings;
  const target = settings?.monthlyNetCashTargetCents ?? 0;
  const accountTypes = buildAccountTypeIndex(tables.accounts);

  const incomeCents = Math.abs(
    sumCents(lines, (l) => l.kind === "income" && l.amountUsdCents > 0)
  );

  const spendCtx = buildBucketSpendClassContextFromRows(tables);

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

  for (const [bucket, credit] of refundNet.creditsByBucket) {
    bucketTotals.set(bucket, Math.max(0, (bucketTotals.get(bucket) ?? 0) - credit));
  }
  fixedCents = Math.max(
    0,
    fixedCents - (refundNet.creditsBySpendClass.get("fixed") ?? 0)
  );
  variableCents = Math.max(
    0,
    variableCents - (refundNet.creditsBySpendClass.get("variable") ?? 0)
  );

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

export function merchantBreakdownYtdFromTables(
  tables: BudgetTables,
  year: number,
  bucket: string,
  asOf: string = todayIsoDate()
) {
  const start = `${year}-01-01`;
  const lines = getEffectiveLedgerFromTables(tables, {
    startDate: start,
    endDate: asOf,
  });
  const refundNet = refundNetContextForTables(tables, lines);
  const filtered = lines.filter(
    (l) =>
      l.bucket === bucket &&
      !l.excluded &&
      l.kind === "expense" &&
      l.amountUsdCents < 0
  );
  const total = Math.max(
    0,
    filtered.reduce((a, l) => a + Math.abs(l.amountUsdCents), 0) -
      (refundNet.creditsByBucket.get(bucket) ?? 0)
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

export function reconcileTotalsFromTables(
  tables: BudgetTables,
  year: number,
  month: number,
  asOf: string = todayIsoDate()
): { mtdLedgerSpend: number; mtdBucketSum: number; match: boolean } {
  const snap = buildMtdSnapshotFromTables(tables, year, month, asOf);
  const { start } = monthBounds(year, month);
  const { ledgerEndDate } = mtdEffectiveAsOf(year, month, asOf);
  const lines = getEffectiveLedgerFromTables(tables, {
    startDate: start,
    endDate: ledgerEndDate,
  });
  const mtdLedgerSpend = Math.abs(accrualSpendCents(lines));
  const mtdBucketSum = snap.variableBuckets.reduce(
    (a, b) => a + b.spentCents,
    0
  );
  const fixedBucketSum = snap.fixedBuckets.reduce((a, b) => a + b.spentCents, 0);
  const householdBucketSum = mtdBucketSum + fixedBucketSum;
  return {
    mtdLedgerSpend,
    mtdBucketSum,
    match: householdBucketSum <= mtdLedgerSpend + 1,
  };
}