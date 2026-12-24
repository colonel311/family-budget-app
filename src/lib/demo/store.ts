import {
  cloneBudgetTables,
  nextNumericId,
  type BudgetTables,
  type LoanTableRow,
  type MasterTransactionRow,
  type TransactionOverrideRow,
} from "@/lib/budget-tables";
import { buildDemoSeedTables } from "@/lib/demo/seed-tables";
import type { SpendClass, TransactionKind } from "@/db/schema";

export const DEMO_STORAGE_KEY = "family-budget-app-demo-v1";

let memory: BudgetTables | null = null;

function canUseStorage(): boolean {
  return typeof window !== "undefined" && typeof localStorage !== "undefined";
}

function readStored(): BudgetTables | null {
  if (!canUseStorage()) return null;
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as BudgetTables;
  } catch {
    return null;
  }
}

function persist(tables: BudgetTables): void {
  if (!canUseStorage()) return;
  localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(tables));
}

export function getDemoTables(): BudgetTables {
  if (memory) return memory;
  memory = readStored() ?? buildDemoSeedTables();
  persist(memory);
  return memory;
}

export function replaceDemoTables(tables: BudgetTables): BudgetTables {
  memory = tables;
  persist(memory);
  return memory;
}

export function mutateDemoTables(
  mutator: (tables: BudgetTables) => void
): BudgetTables {
  const tables = getDemoTables();
  mutator(tables);
  persist(tables);
  return tables;
}

export function resetDemoTables(): BudgetTables {
  memory = cloneBudgetTables(buildDemoSeedTables());
  persist(memory);
  return memory;
}

export function getDemoMaster(id: string): MasterTransactionRow | undefined {
  return getDemoTables().masters.find((m) => m.id === id);
}

export function upsertDemoOverride(input: {
  masterTransactionId: string;
  bucket?: string | null;
  kind?: TransactionKind | null;
  merchantDisplay?: string | null;
  oneOff?: boolean;
  spendClass?: SpendClass | null;
  notes?: string | null;
  excluded?: boolean;
}): void {
  mutateDemoTables((tables) => {
    const now = new Date().toISOString();
    const existing = tables.overrides.find(
      (o) => o.masterTransactionId === input.masterTransactionId
    );
    if (existing) {
      existing.bucket =
        input.bucket !== undefined ? input.bucket : existing.bucket;
      existing.kind = input.kind !== undefined ? input.kind : existing.kind;
      existing.merchantDisplay =
        input.merchantDisplay !== undefined
          ? input.merchantDisplay
          : existing.merchantDisplay;
      existing.oneOff =
        input.oneOff !== undefined ? input.oneOff : existing.oneOff;
      existing.spendClass =
        input.spendClass !== undefined ? input.spendClass : existing.spendClass;
      existing.notes = input.notes !== undefined ? input.notes : existing.notes;
      existing.excluded =
        input.excluded !== undefined ? input.excluded : existing.excluded;
      existing.updatedAt = now;
      return;
    }
    const row: TransactionOverrideRow = {
      id: nextNumericId(tables.overrides),
      masterTransactionId: input.masterTransactionId,
      bucket: input.bucket ?? null,
      kind: input.kind ?? null,
      merchantDisplay: input.merchantDisplay ?? null,
      oneOff: input.oneOff ?? false,
      spendClass: input.spendClass ?? null,
      notes: input.notes ?? null,
      excluded: input.excluded ?? false,
      updatedAt: now,
    };
    tables.overrides.push(row);
  });
}

export function resetDemoOverride(masterTransactionId: string): void {
  mutateDemoTables((tables) => {
    tables.splits = tables.splits.filter(
      (s) => s.masterTransactionId !== masterTransactionId
    );
    tables.overrides = tables.overrides.filter(
      (o) => o.masterTransactionId !== masterTransactionId
    );
  });
}

export function createDemoRule(input: {
  pattern: string;
  matchField?: "merchant" | "description";
  bucket: string;
  kind: TransactionKind;
  priority?: number;
}) {
  let created!: BudgetTables["rules"][number];
  mutateDemoTables((tables) => {
    created = {
      id: nextNumericId(tables.rules),
      pattern: input.pattern.trim().toLowerCase(),
      matchField: input.matchField ?? "merchant",
      bucket: input.bucket,
      kind: input.kind,
      priority: input.priority ?? 50,
    };
    tables.rules.push(created);
  });
  return created;
}

export function createDemoRuleFromMerchant(input: {
  pattern: string;
  matchField?: "merchant" | "description";
  bucket: string;
  kind: TransactionKind;
  priority?: number;
}) {
  return createDemoRule(input);
}

export function createDemoLoan(
  input: Omit<LoanTableRow, "id" | "createdAt" | "updatedAt">
): LoanTableRow {
  const now = new Date().toISOString();
  let created!: LoanTableRow;
  mutateDemoTables((tables) => {
    created = {
      ...input,
      id: nextNumericId(tables.loans),
      createdAt: now,
      updatedAt: now,
    };
    tables.loans.push(created);
  });
  return created;
}

export function updateDemoLoan(
  id: number,
  input: Partial<LoanTableRow>
): LoanTableRow | undefined {
  let updated: LoanTableRow | undefined;
  mutateDemoTables((tables) => {
    const existing = tables.loans.find((l) => l.id === id);
    if (!existing) return;
    Object.assign(existing, input, { updatedAt: new Date().toISOString() });
    updated = existing;
  });
  return updated;
}
