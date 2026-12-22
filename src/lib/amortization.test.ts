import { describe, expect, it } from "vitest";
import {
  interestFromPaymentHistory,
  lifetimeInterestCents,
  remainingIfContinue,
} from "./amortization";

describe("amortization", () => {
  it("computes lifetime interest for a simple loan", () => {
    const life = lifetimeInterestCents(
      20_000_00,
      600,
      386_66,
      60
    );
    expect(life).toBeGreaterThan(0);
    expect(Number.isFinite(life)).toBe(true);
  });

  it("allocates interest from payment history", () => {
    const payments = [
      { date: "2025-01-15", amountCents: -386_66 },
      { date: "2025-02-15", amountCents: -386_66 },
    ];
    const { interestCents, endingBalanceCents } = interestFromPaymentHistory(
      20_000_00,
      600,
      payments
    );
    expect(interestCents).toBeGreaterThan(0);
    expect(endingBalanceCents).toBeLessThan(20_000_00);
  });

  it("remaining interest decreases on payoff today scenario", () => {
    const rem = remainingIfContinue(15_000_00, 600, 386_66, "2025-12-01");
    expect(rem.remainingInterestCents).toBeGreaterThan(0);
    expect(rem.payoffDate).toBeTruthy();
  });
});