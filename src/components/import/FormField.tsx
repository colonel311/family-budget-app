export const inputClassName =
  "w-full rounded-lg border border-slate-200 px-3 py-2";

export function FormField({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block text-sm">
      <span className="font-medium text-ink">{label}</span>
      {hint && (
        <span className="mt-0.5 block text-xs text-ink-muted">{hint}</span>
      )}
      <div className="mt-1">{children}</div>
    </label>
  );
}