"use client";

import { useCallback, useRef, useState } from "react";

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function formatWhen(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

export type BackupRow = {
  filename: string;
  sizeBytes: number;
  createdAt: string;
};

export type DataInfo = {
  databasePath: string;
  databaseExists: boolean;
  databaseSizeBytes: number;
  backupsDirectory: string;
};

export function DataPersistencePanel({
  dataInfo,
  backups,
  onRefresh,
}: {
  dataInfo: DataInfo | null;
  backups: BackupRow[];
  onRefresh: () => Promise<void>;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "err"; text: string } | null>(
    null
  );
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);

  const flash = (tone: "ok" | "err", text: string) => {
    setMessage({ tone, text });
    setTimeout(() => setMessage(null), 5000);
  };

  const runBackup = useCallback(async () => {
    setBusy("backup");
    try {
      const res = await fetch("/api/data/backup", { method: "POST" });
      const body = await res.json();
      if (!res.ok) {
        flash("err", body.error ?? "Backup failed");
        return;
      }
      flash("ok", `Saved ${body.backup.filename}`);
      await onRefresh();
    } catch {
      flash("err", "Backup failed — is the dev server running?");
    } finally {
      setBusy(null);
    }
  }, [onRefresh]);

  const download = useCallback((file: string) => {
    const url =
      file === "current"
        ? "/api/data/download?file=current"
        : `/api/data/download?file=${encodeURIComponent(file)}`;
    const a = document.createElement("a");
    a.href = url;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }, []);

  const onFileChosen = (file: File | null) => {
    setPendingFile(file);
    setConfirmRestore(false);
    if (file) setConfirmRestore(true);
  };

  const cancelRestore = () => {
    setPendingFile(null);
    setConfirmRestore(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const runRestore = async () => {
    if (!pendingFile) return;
    setBusy("restore");
    try {
      const form = new FormData();
      form.append("file", pendingFile);
      const res = await fetch("/api/data/restore", { method: "POST", body: form });
      const body = await res.json();
      if (!res.ok) {
        flash("err", body.error ?? "Restore failed");
        return;
      }
      const extra = body.previousBackupFilename
        ? ` Your previous database was copied to ${body.previousBackupFilename}.`
        : "";
      flash("ok", `${body.message}${extra}`);
      cancelRestore();
      await onRefresh();
      window.location.reload();
    } catch {
      flash("err", "Restore failed");
    } finally {
      setBusy(null);
    }
  };

  if (!dataInfo) return null;

  const primaryBtn =
    "rounded-lg bg-ink px-4 py-2 text-sm text-white disabled:opacity-50";
  const secondaryBtn =
    "rounded-lg bg-surface px-4 py-2 text-sm ring-1 ring-slate-200 disabled:opacity-50";
  const linkBtn =
    "text-sm font-medium text-ink underline decoration-slate-300 underline-offset-2 hover:decoration-ink disabled:opacity-50";

  return (
    <section className="rounded-2xl border border-slate-200 bg-surface p-5">
      <h3 className="font-medium text-ink">Your data &amp; backups</h3>
      <p className="mt-2 text-sm text-ink-muted">
        Everything you import lives in one SQLite file on <strong>this computer</strong>{" "}
        (local-first — no cloud account). Use the buttons below to save copies; you can
        also copy the file path for Time Machine or a cloud folder.
      </p>

      {message && (
        <p
          className={`mt-3 rounded-lg px-3 py-2 text-sm ${
            message.tone === "ok"
              ? "bg-health-green/10 text-health-green"
              : "bg-red-50 text-red-800"
          }`}
          role="status"
        >
          {message.text}
        </p>
      )}

      <dl className="mt-4 space-y-2 text-sm">
        <div>
          <dt className="text-ink-muted">Database path</dt>
          <dd className="mt-0.5 break-all font-mono text-xs text-ink">
            {dataInfo.databasePath}
          </dd>
        </div>
        <div>
          <dt className="text-ink-muted">Status</dt>
          <dd className="font-medium">
            {dataInfo.databaseExists
              ? `Found · ${formatBytes(dataInfo.databaseSizeBytes)}`
              : "Not created yet — import data or run npm run db:migrate"}
          </dd>
        </div>
      </dl>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          className={primaryBtn}
          disabled={!!busy || !dataInfo.databaseExists}
          onClick={runBackup}
        >
          {busy === "backup" ? "Saving…" : "Save backup now"}
        </button>
        <button
          type="button"
          className={secondaryBtn}
          disabled={!!busy || !dataInfo.databaseExists}
          onClick={() => download("current")}
        >
          Download my data
        </button>
      </div>

      <div className="mt-6">
        <h4 className="text-sm font-medium text-ink">Recent backups</h4>
        <p className="mt-1 text-xs text-ink-muted">
          Stored under{" "}
          <span className="font-mono">{dataInfo.backupsDirectory}</span>
        </p>
        {backups.length === 0 ? (
          <p className="mt-2 text-sm text-ink-muted">
            No backups yet — click <strong>Save backup now</strong> to create one.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-200 rounded-xl bg-white ring-1 ring-slate-200">
            {backups.slice(0, 8).map((b) => (
              <li
                key={b.filename}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
              >
                <div>
                  <span className="font-mono text-xs">{b.filename}</span>
                  <span className="ml-2 text-ink-muted">
                    {formatBytes(b.sizeBytes)} · {formatWhen(b.createdAt)}
                  </span>
                </div>
                <button
                  type="button"
                  className={linkBtn}
                  disabled={!!busy}
                  onClick={() => download(b.filename)}
                >
                  Download
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-6 rounded-xl bg-white p-4 ring-1 ring-slate-200">
        <h4 className="text-sm font-medium text-ink">Restore from a file</h4>
        <p className="mt-1 text-sm text-ink-muted">
          Replace this machine&apos;s budget with a <code className="text-xs">.db</code>{" "}
          copy you saved earlier. Your current database is backed up automatically first.
        </p>

        {!confirmRestore ? (
          <div className="mt-3">
            <input
              ref={fileInputRef}
              type="file"
              accept=".db,application/octet-stream"
              className="text-sm"
              disabled={!!busy}
              onChange={(e) => onFileChosen(e.target.files?.[0] ?? null)}
            />
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            <p className="text-sm text-amber-900 bg-amber-50 rounded-lg px-3 py-2">
              Replace <strong>all</strong> local data with{" "}
              <span className="font-mono text-xs">{pendingFile?.name}</span>? This cannot
              be undone (except from the auto-backup of your current file).
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={primaryBtn}
                disabled={busy === "restore"}
                onClick={runRestore}
              >
                {busy === "restore" ? "Restoring…" : "Yes, restore"}
              </button>
              <button
                type="button"
                className={secondaryBtn}
                disabled={busy === "restore"}
                onClick={cancelRestore}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      <p className="mt-4 text-xs text-ink-muted">
        Tip:{" "}
        <code className="rounded bg-white px-1">npm run db:backup</code> does the same
        thing as <strong>Save backup now</strong> from the terminal. Do{" "}
        <strong>not</strong> run <code className="rounded bg-white px-1">npm run db:seed</code>{" "}
        on data you care about — it reloads the demo and wipes your imports.
      </p>
    </section>
  );
}