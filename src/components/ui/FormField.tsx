"use client";

import {
  cloneElement,
  isValidElement,
  useId,
  type ReactElement,
} from "react";
import clsx from "clsx";

const controlClassName =
  "w-full rounded-lg border border-slate-500 bg-white px-3 py-2 text-sm text-ink min-h-[44px] sm:min-h-[36px] disabled:cursor-not-allowed disabled:bg-surface disabled:text-ink-muted";

export function Field({
  label,
  htmlFor,
  helper,
  error,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  helper?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const autoId = useId();
  const id = htmlFor ?? autoId;
  const helperId = helper ? `${id}-helper` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [helperId, errorId].filter(Boolean).join(" ") || undefined;

  const control = isValidElement(children)
    ? cloneElement(children as ReactElement<Record<string, unknown>>, {
        id: (children.props as { id?: string }).id ?? id,
        "aria-describedby":
          (children.props as { "aria-describedby"?: string })[
            "aria-describedby"
          ] ?? describedBy,
        "aria-invalid": error
          ? true
          : (children.props as { "aria-invalid"?: boolean })["aria-invalid"],
      })
    : children;

  return (
    <div className={clsx("block", className)}>
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
      </label>
      <div className="mt-1">{control}</div>
      {helper ? (
        <p id={helperId} className="mt-1 text-xs text-ink-muted">
          {helper}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="mt-1 text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export const FormField = Field;

export function TextInput({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={clsx(
        controlClassName,
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
        className
      )}
      {...props}
    />
  );
}

export function SelectInput({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={clsx(
        controlClassName,
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
}
