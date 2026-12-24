"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";

const links = [
  { href: "/", label: "MTD Actuals" },
  { href: "/ytd", label: "YTD Cash & P&L" },
  { href: "/transactions", label: "Transactions" },
  { href: "/rules", label: "Rules" },
  { href: "/import", label: "Import" },
  { href: "/loans", label: "Loans" },
  { href: "/settings", label: "Settings" },
];

export function Nav() {
  const rawPathname = usePathname();
  const pathname = rawPathname.replace(/\/$/, "") || "/";
  return (
    <header className="flex flex-col gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="text-sm font-medium text-ink-muted">
          Local-first · No bank login
        </p>
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center text-2xl font-semibold tracking-tight text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:min-h-[36px]"
        >
          Budget
        </Link>
      </div>
      <nav aria-label="Main navigation" className="flex flex-wrap gap-2">
        {links.map((l) => {
          const active = pathname === l.href;
          return (
            <Link
              key={l.href}
              href={l.href}
              aria-current={active ? "page" : undefined}
              className={clsx(
                "inline-flex min-h-[44px] items-center rounded-full border px-3 py-2 text-sm font-medium transition-colors sm:min-h-[36px]",
                "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                active
                  ? "border-ink bg-ink text-white hover:bg-ink/90 active:bg-ink"
                  : "border-slate-200 bg-white text-ink-muted hover:bg-surface hover:text-ink active:bg-slate-100",
              )}
            >
              {l.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
