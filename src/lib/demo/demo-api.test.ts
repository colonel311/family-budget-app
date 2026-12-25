import { afterEach, describe, expect, it } from "vitest";
import { handleDemoApi } from "./handle-api";
import { resetDemoTables } from "./store";
import { buildDemoSeedTables } from "./seed-tables";
import { buildYtdSnapshotFromTables } from "@/lib/ledger-compute";
import { orderSankeyGraph } from "@/lib/sankey-order";

afterEach(() => {
  resetDemoTables();
});

describe("browser demo API", () => {
  it("serves MTD actuals from seeded sample data", async () => {
    const res = await handleDemoApi("/api/mtd");
    expect(res.ok).toBe(true);
    const snap = await res.json();
    expect(snap.year).toBe(2025);
    expect(snap.variableBuckets.length).toBeGreaterThan(0);
    expect(snap.recurringBills.length).toBeGreaterThan(0);
  });

  it("builds an uncrossed YTD Sankey with operating surplus", async () => {
    const tables = buildDemoSeedTables();
    const snap = buildYtdSnapshotFromTables(tables, 2025, "2025-12-31");
    expect(snap.sankeyNodes.some((n) => n.id === "surplus")).toBe(true);
    const ordered = orderSankeyGraph(snap.sankeyNodes, snap.sankeyLinks);
    expect(ordered.nodes.some((n) => n.id === "surplus")).toBe(true);

    const res = await handleDemoApi("/api/ytd");
    expect(res.ok).toBe(true);
    const body = await res.json();
    expect(body.sankeyNodes.length).toBeGreaterThan(0);
  });

  it("filters and overrides transactions in memory", async () => {
    const list = await handleDemoApi(
      "/api/transactions?year=2025&month=6&search=COSTCO"
    );
    const data = await list.json();
    expect(data.transactions.length).toBeGreaterThan(0);
    const masterId = data.transactions[0].masterId as string;

    const patch = await handleDemoApi(`/api/transactions/${masterId}`, {
      method: "PATCH",
      body: JSON.stringify({ merchantDisplay: "Costco demo edit" }),
    });
    expect(patch.ok).toBe(true);

    const edited = await handleDemoApi(
      "/api/transactions?year=2025&month=6&search=Costco%20demo%20edit"
    );
    const editedBody = await edited.json();
    expect(editedBody.transactions[0].merchantDisplay).toBe("Costco demo edit");
  });

  it("returns a friendly notice for SQLite restore", async () => {
    const res = await handleDemoApi("/api/data/restore", { method: "POST" });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/local SQLite app/i);
  });
});
