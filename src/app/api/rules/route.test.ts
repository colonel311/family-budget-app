import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeDatabase } from "@/db/client";
import { migrateFreshDb, removeDbArtifacts } from "@/test/isolated-db";
import { GET, POST } from "./route";
import {
  DELETE,
  GET as GET_BY_ID,
  PATCH,
} from "./[id]/route";

const testDb = path.join(process.cwd(), "data", "test-rules-api.db");

beforeAll(() => {
  process.env.DATABASE_URL = testDb;
});

afterAll(() => {
  closeDatabase();
  removeDbArtifacts(testDb);
});

beforeEach(() => {
  migrateFreshDb(testDb);
});

describe("/api/rules", () => {
  it("POST creates a rule and GET lists it", async () => {
    const createRes = await POST(
      new Request("http://localhost/api/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pattern: "COSTCO",
          matchField: "merchant",
          bucket: "Groceries",
          kind: "expense",
          priority: 50,
        }),
      })
    );
    expect(createRes.status).toBe(201);
    const created = await createRes.json();
    expect(created.rule.pattern).toBe("costco");

    const listRes = await GET();
    const list = await listRes.json();
    expect(list.rules).toHaveLength(1);
  });

  it("POST rejects invalid JSON", async () => {
    const res = await POST(
      new Request("http://localhost/api/rules", {
        method: "POST",
        body: "{",
        headers: { "Content-Type": "application/json" },
      })
    );
    expect(res.status).toBe(400);
  });

  it("PATCH and DELETE by id", async () => {
    const createRes = await POST(
      new Request("http://localhost/api/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pattern: "shell",
          bucket: "Gas",
          kind: "expense",
        }),
      })
    );
    const { rule } = await createRes.json();

    const patchRes = await PATCH(
      new Request(`http://localhost/api/rules/${rule.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bucket: "Transport" }),
      }),
      { params: Promise.resolve({ id: String(rule.id) }) }
    );
    expect(patchRes.status).toBe(200);
    const patched = await patchRes.json();
    expect(patched.rule.bucket).toBe("Transport");

    const getRes = await GET_BY_ID(
      new Request(`http://localhost/api/rules/${rule.id}`),
      { params: Promise.resolve({ id: String(rule.id) }) }
    );
    expect(getRes.status).toBe(200);

    const delRes = await DELETE(
      new Request(`http://localhost/api/rules/${rule.id}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: String(rule.id) }) }
    );
    expect(delRes.status).toBe(200);

    const missing = await GET_BY_ID(
      new Request(`http://localhost/api/rules/${rule.id}`),
      { params: Promise.resolve({ id: String(rule.id) }) }
    );
    expect(missing.status).toBe(404);
  });

  it("returns 400 for invalid rule id", async () => {
    const res = await GET_BY_ID(
      new Request("http://localhost/api/rules/0"),
      { params: Promise.resolve({ id: "0" }) }
    );
    expect(res.status).toBe(400);
  });
});