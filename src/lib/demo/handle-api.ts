import type { TransactionKind } from "@/db/schema";
import {
  maxDateFromRows,
  referenceAsOfDateFromMax,
} from "@/lib/reference-date-compute";
import {
  buildMtdSnapshotFromTables,
  buildYtdSnapshotFromTables,
  getEffectiveLedgerFromTables,
  merchantBreakdownYtdFromTables,
} from "@/lib/ledger-compute";
import { buildAllLoanSnapshotsFromTables, buildLoanSnapshotFromTables } from "@/lib/loans-compute";
import {
  detectFixedExpenseProposals,
  type CommitmentProposalContext,
} from "@/lib/fixed-expense-proposals-compute";
import { detectRefundNetProposals } from "@/lib/refund-net-proposals-compute";
import { buildBucketSpendClassContextFromRows } from "@/lib/spend-class-compute";
import {
  mapRows,
  parseCsv,
  previewImportAgainstIds,
  validateColumnMapping,
  type ColumnMapping,
} from "@/lib/import-csv-parse";
import {
  parseAccountingInputToLedgerCents,
  validateAccountingInput,
} from "@/lib/accounting-amount";
import { parseUsdToCents } from "@/lib/money";
import { deterministicId } from "@/lib/import-csv-parse";
import { nextNumericId } from "@/lib/budget-tables";
import {
  createDemoLoan,
  createDemoRuleFromMerchant,
  getDemoMaster,
  getDemoTables,
  mutateDemoTables,
  resetDemoOverride,
  updateDemoLoan,
  upsertDemoOverride,
} from "@/lib/demo/store";
import { demoBasePath } from "@/lib/demo-mode";
import { parseMtdMonthFromSearch } from "@/lib/mtd-navigation";
import {
  LEDGER_LINE_ORDER_DESC,
  paginateLedgerLines,
  parseTransactionsListQuery,
} from "@/lib/transactions-list";
import { settingsPutSchema } from "@/lib/settings-put-schema";
import {
  categorizationRuleInputSchema,
  categorizationRulePatchSchema,
} from "@/lib/categorization-rules-schema";
import { createDemoRule } from "@/lib/demo/store";

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function demoNotice(action: string): Response {
  return json(
    {
      error: `${action} needs the local SQLite app. This interactive demo keeps sample data in your browser — use Reset demo data to start over.`,
    },
    400
  );
}

function requestUrl(input: RequestInfo | URL): URL {
  if (typeof input === "string") {
    return new URL(input, "http://demo.local");
  }
  if (input instanceof URL) {
    return new URL(input.toString(), "http://demo.local");
  }
  return new URL(input.url, "http://demo.local");
}

function apiPath(url: URL): string {
  let pathname = url.pathname;
  const base = demoBasePath();
  if (base && pathname.startsWith(base)) {
    pathname = pathname.slice(base.length) || "/";
  }
  return pathname;
}

function asOfFromTables(): string {
  const tables = getDemoTables();
  return referenceAsOfDateFromMax(
    maxDateFromRows(tables.masters.map((m) => m.date))
  );
}

function proposalContext(): CommitmentProposalContext {
  const tables = getDemoTables();
  return {
    bucketCtx: buildBucketSpendClassContextFromRows(tables),
    recurringBillBuckets: new Set(tables.recurringBills.map((b) => b.bucket)),
  };
}

async function readBody(init?: RequestInit): Promise<unknown> {
  if (!init?.body) return {};
  if (typeof init.body === "string") {
    return JSON.parse(init.body);
  }
  return {};
}

export async function handleDemoApi(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  const url = requestUrl(input);
  const path = apiPath(url);
  const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
  const tables = getDemoTables();
  const asOfDefault = asOfFromTables();

  if (path === "/api/mtd" && method === "GET") {
    const asOf = url.searchParams.get("asOf") ?? asOfDefault;
    const navAnchor = {
      year: Number(asOfDefault.slice(0, 4)),
      month: Number(asOfDefault.slice(5, 7)),
    };
    const hasYear = url.searchParams.has("year");
    const hasMonth = url.searchParams.has("month");
    let selected = navAnchor;
    if (hasYear || hasMonth) {
      const parsed = parseMtdMonthFromSearch(
        url.searchParams.get("year"),
        url.searchParams.get("month")
      );
      if (!parsed) {
        return json({ error: "Invalid year or month query parameter." }, 400);
      }
      selected = parsed;
    }
    const snap = buildMtdSnapshotFromTables(
      tables,
      selected.year,
      selected.month,
      asOf
    );
    return json({ ...snap, navAnchor });
  }

  if (path === "/api/ytd" && method === "GET") {
    const asOf = url.searchParams.get("asOf") ?? asOfDefault;
    const year = Number(url.searchParams.get("year") ?? asOf.slice(0, 4));
    return json(buildYtdSnapshotFromTables(tables, year, asOf));
  }

  if (path === "/api/merchants" && method === "GET") {
    const asOf = url.searchParams.get("asOf") ?? asOfDefault;
    const year = Number(url.searchParams.get("year") ?? asOf.slice(0, 4));
    const bucket = url.searchParams.get("bucket");
    if (!bucket) return json({ error: "bucket required" }, 400);
    return json(merchantBreakdownYtdFromTables(tables, year, bucket, asOf));
  }

  if (path === "/api/transactions" && method === "GET") {
    const parsed = parseTransactionsListQuery(url.searchParams, {
      year: Number(asOfDefault.slice(0, 4)),
      month: Number(asOfDefault.slice(5, 7)),
      asOf: asOfDefault,
    });
    if ("error" in parsed) {
      return json({ error: parsed.error }, 400);
    }
    const lines = getEffectiveLedgerFromTables(tables, parsed.filters);
    const page = paginateLedgerLines(lines, parsed.offset, parsed.limit);
    return json({
      ...page,
      scope: parsed.scope,
      order: LEDGER_LINE_ORDER_DESC,
    });
  }

  const txnMatch = path.match(/^\/api\/transactions\/([^/]+)(?:\/(rule))?$/);
  if (txnMatch) {
    const id = decodeURIComponent(txnMatch[1]);
    const isRule = txnMatch[2] === "rule";
    const master = getDemoMaster(id);
    if (!master) return json({ error: "Not found" }, 404);

    if (!isRule && method === "GET") {
      return json({ master });
    }
    if (!isRule && method === "PATCH") {
      const body = (await readBody(init)) as Record<string, unknown>;
      upsertDemoOverride({
        masterTransactionId: id,
        bucket: body.bucket as string | undefined,
        kind: body.kind as TransactionKind | undefined,
        merchantDisplay: body.merchantDisplay as string | undefined,
        oneOff: body.oneOff as boolean | undefined,
        notes: body.notes as string | undefined,
        excluded: body.excluded as boolean | undefined,
      });
      return json({ ok: true });
    }
    if (!isRule && method === "DELETE") {
      resetDemoOverride(id);
      return json({ ok: true });
    }
    if (isRule && method === "POST") {
      const body = ((await readBody(init)) ?? {}) as Record<string, unknown>;
      const parsed = categorizationRuleInputSchema.safeParse({
        pattern: body.pattern ?? master.merchantRaw,
        matchField: body.matchField ?? "merchant",
        bucket: body.bucket,
        kind: body.kind,
        priority: body.priority ?? 50,
      });
      if (!parsed.success) {
        const message = parsed.error.errors.map((e) => e.message).join("; ");
        return json({ error: message }, 400);
      }
      const rule = createDemoRuleFromMerchant(parsed.data);
      return json({ ok: true, rule });
    }
  }

  if (path === "/api/settings" && method === "GET") {
    const encoded = JSON.stringify(tables);
    const { buildEffectiveCategoryLimits } = await import(
      "@/lib/category-limits-compute"
    );
    return json({
      settings: tables.settings,
      categoryLimits: buildEffectiveCategoryLimits(tables),
      recurringBills: tables.recurringBills,
      sinkingFunds: tables.sinkingFunds,
      dataInfo: {
        databasePath: "browser://localStorage/family-budget-app-demo",
        databaseExists: true,
        databaseSizeBytes: encoded.length,
        backupsDirectory: "browser://localStorage",
      },
    });
  }

  if (path === "/api/settings" && method === "PUT") {
    const parsed = settingsPutSchema.safeParse(await readBody(init));
    if (!parsed.success) {
      const message = parsed.error.errors.map((e) => e.message).join("; ");
      return json({ error: message }, 400);
    }
    const body = parsed.data;
    try {
      mutateDemoTables((next) => {
        if (body.monthlyNetCashTargetCents !== undefined) {
          next.settings = {
            id: 1,
            monthlyNetCashTargetCents: body.monthlyNetCashTargetCents,
          };
        }
        if (body.categoryLimits) {
          for (const row of body.categoryLimits) {
            const existing = next.categoryLimits.find(
              (l) => l.bucket === row.bucket
            );
            if (existing) {
              existing.monthlyLimitCents = row.monthlyLimitCents;
              if (row.spendClass) existing.spendClass = row.spendClass;
            } else {
              next.categoryLimits.push({
                id: nextNumericId(next.categoryLimits),
                bucket: row.bucket,
                monthlyLimitCents: row.monthlyLimitCents,
                spendClass: row.spendClass ?? "variable",
              });
            }
          }
        }
        if (body.recurringBills) {
          const existingIds = new Set(next.recurringBills.map((b) => b.id));
          const retained = new Set<number>();
          const updated = [];
          for (const bill of body.recurringBills) {
            if (bill.id !== undefined) {
              if (!existingIds.has(bill.id)) {
                throw new Error(`Recurring bill id ${bill.id} was not found.`);
              }
              updated.push({ ...bill, id: bill.id });
              retained.add(bill.id);
            } else {
              const id = nextNumericId([...next.recurringBills, ...updated]);
              updated.push({ ...bill, id });
              retained.add(id);
            }
          }
          const deleted = next.recurringBills
            .map((b) => b.id)
            .filter((id) => !retained.has(id));
          next.recurringBills = updated;
          for (const loan of next.loans) {
            if (loan.recurringBillId && deleted.includes(loan.recurringBillId)) {
              loan.recurringBillId = null;
            }
          }
        }
        if (body.sinkingFunds) {
          const existingIds = new Set(next.sinkingFunds.map((f) => f.id));
          const updated = [];
          for (const fund of body.sinkingFunds) {
            if (fund.id !== undefined) {
              if (!existingIds.has(fund.id)) {
                throw new Error(`Sinking fund id ${fund.id} was not found.`);
              }
              updated.push({ ...fund, id: fund.id });
            } else {
              const id = nextNumericId([...next.sinkingFunds, ...updated]);
              updated.push({ ...fund, id });
            }
          }
          next.sinkingFunds = updated;
        }
      });
    } catch (err) {
      return json(
        { error: err instanceof Error ? err.message : "Could not save settings." },
        400
      );
    }
    return json({ ok: true });
  }

  if (path === "/api/rules" && method === "GET") {
    const rules = [...getDemoTables().rules].sort(
      (a, b) => a.priority - b.priority || a.id - b.id
    );
    return json({ rules });
  }

  if (path === "/api/rules" && method === "POST") {
    const parsed = categorizationRuleInputSchema.safeParse(await readBody(init));
    if (!parsed.success) {
      const message = parsed.error.errors.map((e) => e.message).join("; ");
      return json({ error: message }, 400);
    }
    const rule = createDemoRule(parsed.data);
    return json({ rule }, 201);
  }

  const ruleMatch = path.match(/^\/api\/rules\/([^/]+)$/);
  if (ruleMatch) {
    const id = Number(ruleMatch[1]);
    if (!Number.isInteger(id) || id < 1) {
      return json({ error: "Invalid rule id" }, 400);
    }
    const existing = getDemoTables().rules.find((r) => r.id === id);
    if (!existing) return json({ error: "Not found" }, 404);
    if (method === "GET") return json({ rule: existing });
    if (method === "PATCH") {
      const parsed = categorizationRulePatchSchema.safeParse(await readBody(init));
      if (!parsed.success) {
        const message = parsed.error.errors.map((e) => e.message).join("; ");
        return json({ error: message }, 400);
      }
      if (Object.keys(parsed.data).length === 0) {
        return json({ error: "No fields to update." }, 400);
      }
      mutateDemoTables((next) => {
        const row = next.rules.find((r) => r.id === id);
        if (!row) return;
        if (parsed.data.pattern !== undefined) {
          row.pattern = parsed.data.pattern;
        }
        if (parsed.data.matchField !== undefined) {
          row.matchField = parsed.data.matchField;
        }
        if (parsed.data.bucket !== undefined) row.bucket = parsed.data.bucket;
        if (parsed.data.kind !== undefined) row.kind = parsed.data.kind;
        if (parsed.data.priority !== undefined) {
          row.priority = parsed.data.priority;
        }
      });
      return json({
        rule: getDemoTables().rules.find((r) => r.id === id),
      });
    }
    if (method === "DELETE") {
      mutateDemoTables((next) => {
        next.rules = next.rules.filter((r) => r.id !== id);
      });
      return json({ ok: true });
    }
  }

  if (path === "/api/loans" && method === "GET") {
    const asOf = url.searchParams.get("asOf") ?? asOfDefault;
    return json({
      loans: buildAllLoanSnapshotsFromTables(getDemoTables(), asOf),
      recurringBills: getDemoTables().recurringBills,
    });
  }

  if (path === "/api/loans" && method === "POST") {
    const body = (await readBody(init)) as Record<string, unknown>;
    if (
      !body.name ||
      body.originalPrincipalCents == null ||
      body.currentBalanceCents == null ||
      body.annualRateBps == null ||
      body.monthlyPaymentCents == null ||
      body.termMonths == null ||
      !body.originationDate ||
      !body.paymentBucket
    ) {
      return json({ error: "Missing required loan fields" }, 400);
    }
    const loan = createDemoLoan({
      name: String(body.name),
      lender: (body.lender as string | null) ?? null,
      originalPrincipalCents: Number(body.originalPrincipalCents),
      currentBalanceCents: Number(body.currentBalanceCents),
      annualRateBps: Number(body.annualRateBps),
      monthlyPaymentCents: Number(body.monthlyPaymentCents),
      termMonths: Number(body.termMonths),
      originationDate: String(body.originationDate),
      interestPaidPriorCents: Number(body.interestPaidPriorCents ?? 0),
      paymentBucket: String(body.paymentBucket),
      recurringBillId:
        body.recurringBillId == null ? null : Number(body.recurringBillId),
      notes: (body.notes as string | null) ?? null,
    });
    return json({
      loan: buildLoanSnapshotFromTables(getDemoTables(), loan, asOfDefault),
    });
  }

  const loanMatch = path.match(/^\/api\/loans\/([^/]+)$/);
  if (loanMatch) {
    const loanId = Number(loanMatch[1]);
    const existing = getDemoTables().loans.find((l) => l.id === loanId);
    if (!existing) return json({ error: "Not found" }, 404);
    if (method === "PATCH") {
      const body = (await readBody(init)) as Record<string, unknown>;
      const updated = updateDemoLoan(loanId, {
        ...(body.name !== undefined ? { name: String(body.name) } : {}),
        ...(body.lender !== undefined
          ? { lender: (body.lender as string | null) ?? null }
          : {}),
        ...(body.originalPrincipalCents !== undefined
          ? { originalPrincipalCents: Number(body.originalPrincipalCents) }
          : {}),
        ...(body.currentBalanceCents !== undefined
          ? { currentBalanceCents: Number(body.currentBalanceCents) }
          : {}),
        ...(body.annualRateBps !== undefined
          ? { annualRateBps: Number(body.annualRateBps) }
          : {}),
        ...(body.monthlyPaymentCents !== undefined
          ? { monthlyPaymentCents: Number(body.monthlyPaymentCents) }
          : {}),
        ...(body.termMonths !== undefined
          ? { termMonths: Number(body.termMonths) }
          : {}),
        ...(body.originationDate !== undefined
          ? { originationDate: String(body.originationDate) }
          : {}),
        ...(body.interestPaidPriorCents !== undefined
          ? { interestPaidPriorCents: Number(body.interestPaidPriorCents) }
          : {}),
        ...(body.paymentBucket !== undefined
          ? { paymentBucket: String(body.paymentBucket) }
          : {}),
        ...(body.recurringBillId !== undefined
          ? {
              recurringBillId:
                body.recurringBillId == null
                  ? null
                  : Number(body.recurringBillId),
            }
          : {}),
        ...(body.notes !== undefined
          ? { notes: (body.notes as string | null) ?? null }
          : {}),
      });
      return json({
        loan: buildLoanSnapshotFromTables(
          getDemoTables(),
          updated!,
          asOfDefault
        ),
      });
    }
    if (method === "DELETE") {
      mutateDemoTables((next) => {
        next.loans = next.loans.filter((l) => l.id !== loanId);
      });
      return json({ ok: true });
    }
  }

  if (path.startsWith("/api/classification/proposals") && method === "GET") {
    const minConfidence = Number(url.searchParams.get("minConfidence") ?? "0");
    const dismissed = new Set(tables.dismissals.map((d) => d.proposalKey));
    const lines = getEffectiveLedgerFromTables(tables);
    const proposals = detectFixedExpenseProposals(lines, {
      minConfidence: Number.isFinite(minConfidence) ? minConfidence : 0,
      context: proposalContext(),
    }).filter((p) => !dismissed.has(p.proposalKey));
    return json({ proposals });
  }

  if (path === "/api/classification/proposals" && method === "POST") {
    const body = (await readBody(init)) as {
      action?: "accept" | "dismiss";
      proposalKey?: string;
    };
    if (!body.proposalKey || !body.action) {
      return json({ error: "proposalKey and action are required" }, 400);
    }
    if (body.action === "dismiss") {
      mutateDemoTables((next) => {
        const existing = next.dismissals.find(
          (d) => d.proposalKey === body.proposalKey
        );
        if (existing) existing.dismissedAt = new Date().toISOString();
        else {
          next.dismissals.push({
            proposalKey: body.proposalKey!,
            dismissedAt: new Date().toISOString(),
          });
        }
      });
      return json({ ok: true });
    }
    if (body.action === "accept") {
      const lines = getEffectiveLedgerFromTables(getDemoTables());
      const proposals = detectFixedExpenseProposals(lines, {
        minConfidence: 0,
        context: proposalContext(),
      });
      const proposal = proposals.find((p) => p.proposalKey === body.proposalKey);
      if (!proposal) {
        return json({ error: "Proposal not found or no longer active" }, 404);
      }
      mutateDemoTables((next) => {
        const day =
          proposal.typicalDayOfMonth &&
          proposal.typicalDayOfMonth >= 1 &&
          proposal.typicalDayOfMonth <= 28
            ? proposal.typicalDayOfMonth
            : 15;
        const name =
          proposal.merchant && proposal.merchant !== proposal.bucket
            ? `${proposal.bucket} (${proposal.merchant})`
            : proposal.bucket;
        next.recurringBills.push({
          id: nextNumericId(next.recurringBills),
          name,
          bucket: proposal.bucket,
          expectedAmountCents: proposal.typicalAmountCents,
          expectedDayOfMonth: day,
        });
      });
      return json({ ok: true, action: "recurring_bill" });
    }
    return json({ error: "Unknown action" }, 400);
  }

  if (path.startsWith("/api/refund-net/proposals") && method === "GET") {
    const minConfidence = Number(url.searchParams.get("minConfidence") ?? "0.55");
    const tables = getDemoTables();
    const dismissed = new Set(
      tables.dismissals
        .map((d) => d.proposalKey)
        .filter((k) => k.startsWith("refund_net|"))
    );
    const links = tables.refundNetLinks;
    const lines = getEffectiveLedgerFromTables(tables);
    const proposals = detectRefundNetProposals({
      lines,
      linkedRefundIds: new Set(links.map((l) => l.refundMasterId)),
      linkedPurchaseIds: new Set(links.map((l) => l.purchaseMasterId)),
      dismissedKeys: dismissed,
      minConfidence: Number.isFinite(minConfidence) ? minConfidence : 0.55,
    });
    return json({ proposals });
  }

  if (path === "/api/refund-net/proposals" && method === "POST") {
    const body = (await readBody(init)) as {
      action?: "accept" | "dismiss";
      proposalKey?: string;
    };
    if (!body.proposalKey || !body.action) {
      return json({ error: "proposalKey and action are required" }, 400);
    }
    if (body.action === "dismiss") {
      mutateDemoTables((next) => {
        const existing = next.dismissals.find(
          (d) => d.proposalKey === body.proposalKey
        );
        if (existing) existing.dismissedAt = new Date().toISOString();
        else {
          next.dismissals.push({
            proposalKey: body.proposalKey!,
            dismissedAt: new Date().toISOString(),
          });
        }
      });
      return json({ ok: true });
    }
    if (body.action === "accept") {
      const tables = getDemoTables();
      const dismissed = new Set(
        tables.dismissals
          .map((d) => d.proposalKey)
          .filter((k) => k.startsWith("refund_net|"))
      );
      const lines = getEffectiveLedgerFromTables(tables);
      const proposals = detectRefundNetProposals({
        lines,
        linkedRefundIds: new Set(tables.refundNetLinks.map((l) => l.refundMasterId)),
        linkedPurchaseIds: new Set(
          tables.refundNetLinks.map((l) => l.purchaseMasterId)
        ),
        dismissedKeys: dismissed,
        minConfidence: 0,
      });
      const proposal = proposals.find((p) => p.proposalKey === body.proposalKey);
      if (!proposal) {
        return json({ error: "Proposal not found or no longer active" }, 404);
      }
      mutateDemoTables((next) => {
        next.refundNetLinks.push({
          id: nextNumericId(next.refundNetLinks),
          refundMasterId: proposal.refundMasterId,
          purchaseMasterId: proposal.purchaseMasterId,
          confirmedAt: new Date().toISOString(),
        });
      });
      return json({ ok: true });
    }
    return json({ error: "Unknown action" }, 400);
  }

  if (path === "/api/import" && method === "POST") {
    try {
      const body = (await readBody(init)) as {
        csv?: string;
        mapping?: ColumnMapping;
        dryRun?: boolean;
        source?: string;
        accountingSigns?: boolean;
      };
      const csv = body.csv ?? "";
      const mapping = body.mapping;
      if (!mapping || typeof mapping !== "object") {
        return json({ error: "Column mapping is required" }, 400);
      }
      const rows = parseCsv(csv);
      validateColumnMapping(rows, mapping);
      const mapped = mapRows(
        rows,
        mapping,
        body.source ?? "csv_upload",
        Boolean(body.accountingSigns)
      );
      const existingIds = new Set(getDemoTables().masters.map((m) => m.id));
      const preview = previewImportAgainstIds(mapped, existingIds);
      if (body.dryRun) {
        return json({ preview, sample: mapped.slice(0, 5) });
      }
      const now = new Date().toISOString();
      let inserted = 0;
      let skipped = 0;
      mutateDemoTables((next) => {
        const ids = new Set(next.masters.map((m) => m.id));
        for (const m of mapped) {
          if (ids.has(m.id)) {
            skipped += 1;
            continue;
          }
          next.masters.push({
            ...m,
            importedAt: now,
          });
          ids.add(m.id);
          inserted += 1;
        }
      });
      return json({ preview, result: { inserted, skipped } });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Import failed unexpectedly";
      const status =
        err instanceof Error &&
        /^Invalid |^Column mapping|^CSV missing/.test(err.message)
          ? 400
          : 500;
      return json({ error: message }, status);
    }
  }

  if (path === "/api/import/single" && method === "POST") {
    const body = (await readBody(init)) as Record<string, unknown>;
    if (!body.date || !body.account || !body.merchantRaw || body.amount == null) {
      return json(
        { error: "date, account, merchant, and amount are required" },
        400
      );
    }
    const kind = (body.kind as TransactionKind) ?? "expense";
    let amountUsdCents: number;
    try {
      if (typeof body.amountUsdCents === "number") {
        amountUsdCents = body.amountUsdCents;
      } else {
        const accountingCents = parseUsdToCents(String(body.amount));
        const validation = validateAccountingInput(kind, accountingCents);
        if (validation) return json({ error: validation }, 400);
        amountUsdCents = parseAccountingInputToLedgerCents(String(body.amount));
      }
    } catch {
      return json({ error: "Invalid amount" }, 400);
    }
    const sourceId =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `manual-${Date.now()}`;
    const id = deterministicId("manual", sourceId);
    const now = new Date().toISOString();
    mutateDemoTables((next) => {
      next.masters.push({
        id,
        date: String(body.date),
        account: String(body.account),
        merchantRaw: String(body.merchantRaw),
        descriptionRaw: String(body.descriptionRaw ?? ""),
        amountUsdCents,
        source: "manual",
        sourceId,
        importedAt: now,
      });
    });
    if (body.bucket || body.kind || body.merchantDisplay || body.notes) {
      upsertDemoOverride({
        masterTransactionId: id,
        bucket: (body.bucket as string | null) ?? null,
        kind: (body.kind as TransactionKind | null) ?? null,
        merchantDisplay: (body.merchantDisplay as string | null) ?? null,
        notes: (body.notes as string | null) ?? null,
      });
    }
    return json({ id, inserted: true });
  }

  if (path === "/api/data/backups" && method === "GET") {
    const encoded = JSON.stringify(getDemoTables());
    return json({
      dataInfo: {
        databasePath: "browser://localStorage/family-budget-app-demo",
        databaseExists: true,
        databaseSizeBytes: encoded.length,
        backupsDirectory: "browser://localStorage",
      },
      backups: [],
    });
  }

  if (path === "/api/data/backup" && method === "POST") {
    return demoNotice("Saving a SQLite backup");
  }
  if (path.startsWith("/api/data/download")) {
    return demoNotice("Downloading a SQLite file");
  }
  if (path === "/api/data/restore" && method === "POST") {
    return demoNotice("Restoring a SQLite file");
  }

  return json({ error: `No demo handler for ${method} ${path}` }, 404);
}
