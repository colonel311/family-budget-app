"use client";

import { useCallback, useId, useRef, useState } from "react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  LoadingState,
  StatusBanner,
} from "@/components/ui";
import { apiFetch } from "@/lib/api-fetch";
import { isDemoMode } from "@/lib/demo-mode";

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

const fileInputClassName =
  "block w-full cursor-pointer rounded-lg border border-slate-500 bg-white px-3 py-2 text-sm text-ink min-h-[44px] file:mr-3 file:rounded-lg file:border-0 file:bg-ink file:px-3 file:py-2 file:text-sm file:font-medium file:text-white sm:min-h-[36px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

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
  const detailsPanelId = useId();
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{
    tone: "ok" | "err";
    text: string;
  } | null>(null);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);

  const flash = (tone: "ok" | "err", text: string) => {
    setMessage({ tone, text });
    setTimeout(() => setMessage(null), 5000);
  };

  const runBackup = useCallback(async () => {
    setBusy("backup");
    try {
      const res = await apiFetch("/api/data/backup", { method: "POST" });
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
      const res = await apiFetch("/api/data/restore", { method: "POST", body: form });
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

  if (isDemoMode()) {
    return (
      <Card as="section" variant="page">
        <h2 className="text-lg font-semibold text-ink">Your data &amp; backups</h2>
        <div className="mt-4">
          <StatusBanner variant="info" title="Demo mode">
            SQLite file backup, download, and restore need the local app. This
            interactive demo keeps sample data in your browser. Use Reset demo
            data at the top of the page to start over.
          </StatusBanner>
        </div>
      </Card>
    );
  }

  if (!dataInfo) {
    return (
      <Card as="section" variant="page">
        <h2 className="text-lg font-semibold text-ink">Your data &amp; backups</h2>
        <div className="mt-4">
          <LoadingState label="Loading backup details…" />
        </div>
      </Card>
    );
  }

  return (
    <Card as="section" variant="page">
      <h2 className="text-lg font-semibold text-ink">Your data &amp; backups</h2>
      <p className="mt-2 text-sm text-ink-muted">
        Everything you import lives in one file on{" "}
        <strong className="font-medium text-ink">this computer</strong>. Save a
        copy before big changes, or download the file to keep it somewhere safe.
      </p>

      {message ? (
        <div className="mt-4">
          <StatusBanner
            variant={message.tone === "ok" ? "positive" : "destructive"}
            title={message.tone === "ok" ? "Done" : "Something went wrong"}
          >
            {message.text}
          </StatusBanner>
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Badge variant={dataInfo.databaseExists ? "positive" : "warning"}>
          {dataInfo.databaseExists
            ? `Data file found · ${formatBytes(dataInfo.databaseSizeBytes)}`
            : "Data file not created yet"}
        </Badge>
        {!dataInfo.databaseExists ? (
          <p className="text-sm text-ink-muted">
            Import transactions or open the app after setup to create it.
          </p>
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          type="button"
          disabled={!!busy || !dataInfo.databaseExists}
          onClick={() => void runBackup()}
        >
          {busy === "backup" ? "Saving…" : "Save backup now"}
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={!!busy || !dataInfo.databaseExists}
          onClick={() => download("current")}
        >
          Download my data
        </Button>
      </div>

      <div className="mt-6">
        <h3 className="text-base font-semibold text-ink">Recent backups</h3>
        <p className="mt-1 text-sm text-ink-muted">
          Earlier copies you can download if you need to go back.
        </p>
        {backups.length === 0 ? (
          <div className="mt-3">
            <EmptyState
              title="No backups yet"
              description="Save a backup now to create the first copy."
            />
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
            {backups.slice(0, 8).map((backup) => (
              <li
                key={backup.filename}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="break-all font-mono text-xs text-ink">
                    {backup.filename}
                  </p>
                  <p className="mt-1 tabular-nums text-ink-muted">
                    {formatBytes(backup.sizeBytes)} · {formatWhen(backup.createdAt)}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={!!busy}
                  onClick={() => download(backup.filename)}
                >
                  Download
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Card variant="compact" className="mt-6 bg-surface">
        <h3 className="text-base font-semibold text-ink">Restore from a file</h3>
        <p className="mt-1 text-sm text-ink-muted">
          Replace this computer&apos;s budget with a copy you saved earlier. The
          current file is backed up automatically first.
        </p>

        {!confirmRestore ? (
          <div className="mt-4">
            <Field
              label="Backup file"
              helper="Choose a .db copy from this computer."
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".db,application/octet-stream"
                className={fileInputClassName}
                disabled={!!busy}
                onChange={(e) => onFileChosen(e.target.files?.[0] ?? null)}
              />
            </Field>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <StatusBanner variant="warning" title="Replace all local data?">
              This will replace everything on this computer with{" "}
              <span className="font-medium">{pendingFile?.name}</span>. You can
              undo it only from the automatic backup of the current file.
            </StatusBanner>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="destructive"
                disabled={busy === "restore"}
                onClick={() => void runRestore()}
              >
                {busy === "restore" ? "Restoring…" : "Yes, restore"}
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={busy === "restore"}
                onClick={cancelRestore}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}
      </Card>

      <div className="mt-6">
        <Button
          type="button"
          variant="ghost"
          aria-expanded={detailsOpen}
          aria-controls={detailsPanelId}
          onClick={() => setDetailsOpen((open) => !open)}
        >
          Technical details
        </Button>
        <div
          id={detailsPanelId}
          hidden={!detailsOpen}
          className={detailsOpen ? "mt-4 space-y-3" : undefined}
        >
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="text-ink-muted">Database path</dt>
              <dd className="mt-1 break-all font-mono text-xs text-ink">
                {dataInfo.databasePath}
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">Backups folder</dt>
              <dd className="mt-1 break-all font-mono text-xs text-ink">
                {dataInfo.backupsDirectory}
              </dd>
            </div>
          </dl>
          <p className="text-xs text-ink-muted">
            Tip:{" "}
            <code className="rounded bg-white px-1">npm run db:backup</code> does
            the same thing as <strong>Save backup now</strong> from the terminal.
            Do <strong>not</strong> run{" "}
            <code className="rounded bg-white px-1">npm run db:seed</code> on data
            you care about — it reloads the demo and wipes your imports.
          </p>
        </div>
      </div>
    </Card>
  );
}
