"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  Badge,
  Button,
  Card,
  Field,
  StatTile,
  StatusBanner,
} from "@/components/ui";
import { formatUsd } from "@/lib/money";
import { apiFetch } from "@/lib/api-fetch";
import { withBasePath } from "@/lib/demo-mode";

const DEFAULT_MAPPING = {
  date: "Date",
  account: "Account",
  merchant: "Merchant",
  description: "Description",
  amount: "Amount",
  sourceId: "Transaction ID",
};

const DEFAULT_MAPPING_JSON = JSON.stringify(DEFAULT_MAPPING, null, 2);
const STANDARD_COLUMNS_SUMMARY =
  "Using standard columns (Date, Account, Merchant, Description, Amount, Transaction ID).";

const textareaClassName =
  "w-full rounded-lg border border-slate-500 bg-white px-3 py-2 text-sm text-ink min-h-[44px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

const fileInputClassName =
  "block w-full cursor-pointer rounded-lg border border-slate-500 bg-white px-3 py-2 text-sm text-ink min-h-[44px] file:mr-3 file:rounded-lg file:border-0 file:bg-ink file:px-3 file:py-2 file:text-sm file:font-medium file:text-white sm:min-h-[36px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

type ImportPreview = {
  total: number;
  newCount: number;
  duplicateCount: number;
  duplicates: string[];
  sameFileDuplicateCount: number;
  sameFileDuplicateGroups: { fingerprint: string; ids: string[] }[];
};

type SampleRow = {
  id: string;
  date: string;
  account: string;
  merchantRaw: string;
  descriptionRaw: string;
  amountUsdCents: number;
};

type ImportResult = {
  inserted: number;
  skipped: number;
};

function describeDuplicateGroup(fingerprint: string, count: number): string {
  const [date, account, merchant, amountRaw] = fingerprint.split("|");
  const amount = Number(amountRaw);
  const amountLabel = Number.isFinite(amount) ? formatUsd(amount) : amountRaw;
  return `${date} · ${merchant} · ${account} · ${amountLabel} · ${count} matching rows`;
}

function ImportPreviewCard({
  preview,
  sample,
}: {
  preview: ImportPreview;
  sample: SampleRow[];
}) {
  return (
    <Card variant="compact" className="bg-surface">
      <h3 className="text-base font-semibold text-ink">Import preview</h3>
      <p className="mt-1 text-sm text-ink-muted">
        Review what this file would add before you commit it to the ledger.
      </p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Total rows" value={preview.total} />
        <StatTile label="New transactions" value={preview.newCount} />
        <StatTile
          label="Already imported"
          value={preview.duplicateCount}
          helper="Duplicates already in the ledger"
        />
        <StatTile
          label="Same-file duplicates"
          value={preview.sameFileDuplicateCount}
          helper="Matching rows inside this file"
        />
      </div>

      {preview.sameFileDuplicateGroups.length > 0 ? (
        <div className="mt-4">
          <p className="text-sm font-medium text-ink">
            Same-file duplicate groups
          </p>
          <ul className="mt-2 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
            {preview.sameFileDuplicateGroups.map((group) => (
              <li
                key={group.fingerprint}
                className="px-4 py-3 text-sm tabular-nums text-ink"
              >
                {describeDuplicateGroup(group.fingerprint, group.ids.length)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {sample.length > 0 ? (
        <div className="mt-4">
          <p className="text-sm font-medium text-ink">Sample rows</p>
          <ul className="mt-2 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
            {sample.map((row) => (
              <li
                key={row.id}
                className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3 text-sm"
              >
                <span>
                  <span className="tabular-nums">{row.date}</span>
                  {" · "}
                  {row.merchantRaw}
                  {row.descriptionRaw ? ` · ${row.descriptionRaw}` : ""}
                  {" · "}
                  {row.account}
                </span>
                <span className="font-medium tabular-nums">
                  {formatUsd(row.amountUsdCents)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Card>
  );
}

export function BulkTransactionsPanel() {
  const fileInputId = useId();
  const mappingPanelId = useId();
  const [csv, setCsv] = useState("");
  const [mappingJson, setMappingJson] = useState(DEFAULT_MAPPING_JSON);
  const [mappingExpanded, setMappingExpanded] = useState(false);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [sample, setSample] = useState<SampleRow[]>([]);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [accountingSigns, setAccountingSigns] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const mappingEdited = mappingJson !== DEFAULT_MAPPING_JSON;

  useEffect(() => {
    if (!preview) return;
    previewRef.current?.scrollIntoView({ block: "start" });
  }, [preview]);

  const run = async (dryRun: boolean) => {
    setError(null);
    let mapping;
    try {
      mapping = JSON.parse(mappingJson);
    } catch {
      setError("Mapping must be valid JSON");
      return;
    }
    const res = await apiFetch("/api/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        csv,
        mapping,
        dryRun,
        source: "csv_upload",
        accountingSigns,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Import failed");
      return;
    }
    if (dryRun) {
      setPreview(data.preview);
      setSample(data.sample ?? []);
      setResult(null);
    } else {
      setResult(data.result);
      setPreview(data.preview);
      setSample([]);
    }
  };

  const onFile = (file: File | null) => {
    if (!file) return;
    setSelectedFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => setCsv(String(reader.result ?? ""));
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      <p className="text-sm text-ink-muted">
        Idempotent imports dedupe on source + transaction ID. Master rows are
        append-only. Bank CSVs usually use negative outflows; turn on accounting
        signs if your file uses expense positive / income negative.
      </p>
      <label className="flex min-h-[44px] items-center gap-2 text-sm sm:min-h-[36px]">
        <input
          type="checkbox"
          className="h-5 w-5 shrink-0"
          checked={accountingSigns}
          onChange={(e) => setAccountingSigns(e.target.checked)}
        />
        Amounts use accounting signs (expense +, income −)
      </label>
      <a
        className="inline-flex min-h-[44px] items-center text-sm font-medium text-ink underline sm:min-h-[36px]"
        href={withBasePath("/sample-import-template.csv")}
        download
      >
        Download sample CSV template
      </a>

      <div
        className="rounded-xl border-2 border-dashed border-slate-500 bg-surface p-6"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          onFile(e.dataTransfer.files[0] ?? null);
        }}
      >
        <label
          htmlFor={fileInputId}
          className="block text-sm font-medium text-ink"
        >
          CSV file
        </label>
        <p className="mt-1 text-xs text-ink-muted">
          Drag and drop a CSV file, or choose one from your computer.
        </p>
        <input
          id={fileInputId}
          type="file"
          accept=".csv,text/csv"
          className={`mt-3 ${fileInputClassName}`}
          onChange={(e) => onFile(e.target.files?.[0] ?? null)}
        />
        <p className="mt-2 text-sm text-ink" role="status">
          {selectedFileName
            ? `Selected file: ${selectedFileName}`
            : "No file selected yet."}
        </p>
      </div>

      <div>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="secondary"
            aria-expanded={mappingExpanded}
            aria-controls={mappingPanelId}
            onClick={() => setMappingExpanded((open) => !open)}
          >
            Custom column mapping (advanced)
          </Button>
          {!mappingExpanded && mappingEdited ? (
            <Badge variant="warning">Custom mapping active</Badge>
          ) : null}
        </div>
        {!mappingExpanded && !mappingEdited ? (
          <p className="mt-2 text-sm text-ink-muted">{STANDARD_COLUMNS_SUMMARY}</p>
        ) : null}
        <div
          id={mappingPanelId}
          hidden={!mappingExpanded}
          className={mappingExpanded ? "mt-4 space-y-3" : undefined}
        >
          <p className="text-sm text-ink-muted">
            Only edit this if your bank CSV uses different column headers.
          </p>
          <Field
            label="Column mapping (JSON)"
            helper="Match each ledger field to a header in your CSV."
          >
            <textarea
              className={`${textareaClassName} h-40 font-mono text-xs`}
              value={mappingJson}
              onChange={(e) => setMappingJson(e.target.value)}
            />
          </Field>
          {mappingEdited ? (
            <Button
              type="button"
              variant="ghost"
              onClick={() => setMappingJson(DEFAULT_MAPPING_JSON)}
            >
              Reset to defaults
            </Button>
          ) : null}
        </div>
      </div>

      <Field
        label="CSV contents"
        helper="Paste CSV text here if you are not uploading a file."
      >
        <textarea
          className={`${textareaClassName} h-48 font-mono text-xs`}
          value={csv}
          onChange={(e) => setCsv(e.target.value)}
        />
      </Field>

      {error ? (
        <StatusBanner variant="destructive" title="Import failed">
          {error}
        </StatusBanner>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" onClick={() => run(true)}>
          Dry-run preview
        </Button>
        <Button type="button" onClick={() => run(false)}>
          Commit import
        </Button>
      </div>

      {preview ? (
        <div ref={previewRef}>
          <ImportPreviewCard preview={preview} sample={sample} />
        </div>
      ) : null}
      {result ? (
        <StatusBanner variant="positive" title="Import committed">
          Added {result.inserted} new transaction
          {result.inserted === 1 ? "" : "s"}
          {result.skipped > 0
            ? ` and skipped ${result.skipped} already imported`
            : ""}
          . Refresh dashboards to include new rows.
        </StatusBanner>
      ) : null}
    </div>
  );
}
