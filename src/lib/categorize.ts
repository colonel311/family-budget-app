import type { TransactionKind } from "@/db/schema";
import type { AccountTypeIndex } from "@/lib/accounts-index";

export type RuleRow = {
  pattern: string;
  matchField: "merchant" | "description";
  bucket: string;
  kind: TransactionKind;
  priority: number;
};

export type MasterRow = {
  merchantRaw: string;
  descriptionRaw: string;
  account: string;
  amountUsdCents: number;
};

export type DefaultClassification = {
  bucket: string;
  kind: TransactionKind;
};

function isCcPaymentText(text: string): boolean {
  const t = text.toUpperCase();
  return (
    t.includes("AUTOPAY") ||
    t.includes("AUTO PAY") ||
    t.includes("PAYMENT THANK YOU") ||
    t.includes("CREDIT CARD PAYMENT") ||
    t.includes("CARD PAYMENT")
  );
}

function isTransferText(text: string): boolean {
  const t = text.toUpperCase();
  return (
    t.includes("TRANSFER") ||
    t.includes("XFER") ||
    t.includes("SAVINGS") ||
    t.includes("INTERNAL")
  );
}

export function defaultClassification(
  m: MasterRow,
  accountTypes: AccountTypeIndex
): DefaultClassification {
  const combined = `${m.merchantRaw} ${m.descriptionRaw}`;

  if (accountTypes.savings.has(m.account)) {
    return { bucket: "Internal Transfer", kind: "transfer" };
  }

  if (isCcPaymentText(combined) && accountTypes.checking.has(m.account)) {
    return { bucket: "Credit Card Payoff", kind: "cc_payment" };
  }

  if (accountTypes.card.has(m.account)) {
    if (m.amountUsdCents > 0) {
      return { bucket: "Refunds", kind: "refund_offset" };
    }
    return { bucket: "Uncategorized", kind: "expense" };
  }

  if (m.amountUsdCents > 0) {
    if (
      combined.toUpperCase().includes("PAYROLL") ||
      combined.toUpperCase().includes("DIRECT DEP")
    ) {
      return { bucket: "Income", kind: "income" };
    }
    if (isTransferText(combined)) {
      return { bucket: "Internal Transfer", kind: "transfer" };
    }
    return { bucket: "Income", kind: "income" };
  }

  if (isTransferText(combined)) {
    return { bucket: "Internal Transfer", kind: "transfer" };
  }

  return { bucket: "Uncategorized", kind: "expense" };
}

export function applyRules(
  m: MasterRow,
  rules: RuleRow[]
): DefaultClassification | null {
  const sorted = [...rules].sort((a, b) => a.priority - b.priority);
  const merchant = m.merchantRaw.toLowerCase();
  const description = m.descriptionRaw.toLowerCase();

  for (const rule of sorted) {
    const haystack =
      rule.matchField === "merchant" ? merchant : description;
    if (haystack.includes(rule.pattern.toLowerCase())) {
      return { bucket: rule.bucket, kind: rule.kind };
    }
  }
  return null;
}

export function resolveClassification(
  m: MasterRow,
  rules: RuleRow[],
  accountTypes: AccountTypeIndex
): DefaultClassification {
  return (
    applyRules(m, rules) ?? defaultClassification(m, accountTypes)
  );
}