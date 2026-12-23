import { NextResponse } from "next/server";
import {
  commitImport,
  mapRows,
  parseCsv,
  previewImport,
  validateColumnMapping,
  type ColumnMapping,
} from "@/lib/import-csv";

export async function POST(req: Request) {
  try {
    const contentType = req.headers.get("content-type") ?? "";
    let csv = "";
    let mapping: ColumnMapping;
    let dryRun = false;
    let source = "csv_upload";
    let accountingSigns = false;

    if (contentType.includes("application/json")) {
      const body = await req.json();
      csv = body.csv ?? "";
      mapping = body.mapping;
      dryRun = Boolean(body.dryRun);
      source = body.source ?? source;
      accountingSigns = Boolean(body.accountingSigns);
    } else {
      const form = await req.formData();
      csv = (form.get("csv") as string) ?? "";
      const mappingRaw = (form.get("mapping") as string) ?? "{}";
      try {
        mapping = JSON.parse(mappingRaw) as ColumnMapping;
      } catch {
        return NextResponse.json(
          { error: "Invalid mapping JSON" },
          { status: 400 }
        );
      }
      dryRun = form.get("dryRun") === "true";
      source = (form.get("source") as string) ?? source;
      accountingSigns = form.get("accountingSigns") === "true";
    }

    if (!mapping || typeof mapping !== "object") {
      return NextResponse.json(
        { error: "Column mapping is required" },
        { status: 400 }
      );
    }

    const rows = parseCsv(csv);
    validateColumnMapping(rows, mapping);
    const mapped = mapRows(rows, mapping, source, accountingSigns);
    const preview = previewImport(mapped);
    if (dryRun) {
      return NextResponse.json({ preview, sample: mapped.slice(0, 5) });
    }
    const result = commitImport(mapped);
    return NextResponse.json({ preview, result });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Import failed unexpectedly";
    const status =
      err instanceof Error &&
      /^Invalid |^Column mapping|^CSV missing/.test(err.message)
        ? 400
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}