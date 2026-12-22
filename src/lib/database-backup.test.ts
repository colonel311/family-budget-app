import { describe, expect, it } from "vitest";
import { sanitizeBackupBasename } from "./database-backup";

describe("sanitizeBackupBasename", () => {
  it("accepts valid backup filenames", () => {
    expect(sanitizeBackupBasename("budget-2025-12-22T12-00-00.db")).toBe(
      "budget-2025-12-22T12-00-00.db"
    );
  });

  it("strips directory traversal", () => {
    expect(sanitizeBackupBasename("../../../etc/passwd")).toBeNull();
    expect(sanitizeBackupBasename("../../budget-2025-12-22T12-00-00.db")).toBe(
      "budget-2025-12-22T12-00-00.db"
    );
  });

  it("rejects unexpected names", () => {
    expect(sanitizeBackupBasename("budget.db")).toBeNull();
    expect(sanitizeBackupBasename("evil.db")).toBeNull();
  });
});