"use client";

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function DataPersistencePanel({
  dataInfo,
}: {
  dataInfo: {
    databasePath: string;
    databaseExists: boolean;
    databaseSizeBytes: number;
    backupsDirectory: string;
  } | null;
}) {
  if (!dataInfo) return null;

  return (
    <section className="rounded-2xl border border-slate-200 bg-surface p-5">
      <h3 className="font-medium text-ink">Your data file (local)</h3>
      <p className="mt-2 text-sm text-ink-muted">
        All transactions, overrides, loans, and budget settings live in one
        SQLite file on <strong>this computer</strong>. The app does not sync to
        a cloud account. Copy this file to back up your progress.
      </p>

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
        <div>
          <dt className="text-ink-muted">Backup folder</dt>
          <dd className="mt-0.5 break-all font-mono text-xs text-ink">
            {dataInfo.backupsDirectory}
          </dd>
        </div>
      </dl>

      <div className="mt-4 rounded-xl bg-white p-4 text-sm text-ink-muted ring-1 ring-slate-200">
        <p className="font-medium text-ink">How to save your work</p>
        <ol className="mt-2 list-decimal space-y-1.5 pl-4">
          <li>
            In a terminal at the project root, run{" "}
            <code className="rounded bg-surface px-1 text-xs">npm run db:backup</code>{" "}
            (writes a timestamped copy under <code className="text-xs">data/backups/</code>
            ).
          </li>
          <li>
            Copy <code className="text-xs">data/budget.db</code> to a safe place
            (external drive, cloud folder, Time Machine).
          </li>
          <li>
            Do <strong>not</strong> run <code className="text-xs">npm run db:seed</code> on
            a database you care about — it wipes and reloads the demo.
          </li>
        </ol>
        <p className="mt-3 text-xs">
          See README section <strong>Your data &amp; backups</strong> for restore
          and moving to another machine.
        </p>
      </div>
    </section>
  );
}