import { NextResponse } from "next/server";
import {
  commitImport,
  mapRows,
  parseCsv,
  previewImport,
  type ColumnMapping,
} from "@/lib/import-csv";

export async function POST(req: Request) {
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
    mapping = JSON.parse((form.get("mapping") as string) ?? "{}");
    dryRun = form.get("dryRun") === "true";
    source = (form.get("source") as string) ?? source;
    accountingSigns = form.get("accountingSigns") === "true";
  }

  const rows = parseCsv(csv);
  const mapped = mapRows(rows, mapping, source, accountingSigns);
  const preview = previewImport(mapped);
  if (dryRun) {
    return NextResponse.json({ preview, sample: mapped.slice(0, 5) });
  }
  const result = commitImport(mapped);
  return NextResponse.json({ preview, result });
}