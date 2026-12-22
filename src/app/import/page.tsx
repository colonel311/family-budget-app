"use client";

import { useState } from "react";

const DEFAULT_MAPPING = {
  date: "Date",
  account: "Account",
  merchant: "Merchant",
  description: "Description",
  amount: "Amount",
  sourceId: "Transaction ID",
};

export default function ImportPage() {
  const [csv, setCsv] = useState("");
  const [mappingJson, setMappingJson] = useState(
    JSON.stringify(DEFAULT_MAPPING, null, 2)
  );
  const [preview, setPreview] = useState<object | null>(null);
  const [result, setResult] = useState<object | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (dryRun: boolean) => {
    setError(null);
    let mapping;
    try {
      mapping = JSON.parse(mappingJson);
    } catch {
      setError("Mapping must be valid JSON");
      return;
    }
    const res = await fetch("/api/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ csv, mapping, dryRun, source: "csv_upload" }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Import failed");
      return;
    }
    if (dryRun) setPreview(data);
    else {
      setResult(data);
      setPreview(data.preview);
    }
  };

  const onFile = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setCsv(String(reader.result ?? ""));
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="text-xl font-semibold">Import CSV</h2>
        <p className="text-sm text-ink-muted">
          Idempotent imports dedupe on source + transaction ID. Master rows are append-only.
        </p>
        <a
          className="mt-2 inline-block text-sm font-medium text-health-green underline"
          href="/sample-import-template.csv"
          download
        >
          Download sample CSV template
        </a>
      </div>

      <div
        className="rounded-xl border-2 border-dashed border-slate-200 bg-white p-8 text-center"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          onFile(e.dataTransfer.files[0]);
        }}
      >
        <p className="text-sm text-ink-muted">Drag and drop a CSV file</p>
        <input
          type="file"
          accept=".csv,text/csv"
          className="mt-3 text-sm"
          onChange={(e) => onFile(e.target.files?.[0] ?? null)}
        />
      </div>

      <label className="block text-sm">
        Column mapping (JSON)
        <textarea
          className="mt-1 h-40 w-full rounded-lg border border-slate-200 font-mono text-xs p-3"
          value={mappingJson}
          onChange={(e) => setMappingJson(e.target.value)}
        />
      </label>

      <textarea
        className="h-48 w-full rounded-lg border border-slate-200 font-mono text-xs p-3"
        placeholder="Or paste CSV contents here"
        value={csv}
        onChange={(e) => setCsv(e.target.value)}
      />

      {error && <p className="text-sm text-health-red">{error}</p>}

      <div className="flex gap-3">
        <button
          type="button"
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm"
          onClick={() => run(true)}
        >
          Dry-run preview
        </button>
        <button
          type="button"
          className="rounded-lg bg-ink px-4 py-2 text-sm text-white"
          onClick={() => run(false)}
        >
          Commit import
        </button>
      </div>

      {preview && (
        <pre className="overflow-auto rounded-xl bg-slate-900 p-4 text-xs text-slate-100">
          {JSON.stringify(preview, null, 2)}
        </pre>
      )}
      {result && (
        <p className="text-sm text-health-green">Import committed. Refresh dashboards to include new rows.</p>
      )}
    </div>
  );
}