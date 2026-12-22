"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";

const links = [
  { href: "/", label: "MTD Leak Check" },
  { href: "/ytd", label: "YTD Big Picture" },
  { href: "/transactions", label: "Transactions" },
  { href: "/loans", label: "Loans" },
  { href: "/import", label: "Import" },
  { href: "/settings", label: "Settings" },
];

export function Nav() {
  const pathname = usePathname();
  return (
    <header className="flex flex-col gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="text-sm font-medium text-ink-muted">Local-first · No bank login</p>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">
          Leak Check
        </h1>
      </div>
      <nav className="flex flex-wrap gap-2">
        {links.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className={clsx(
              "rounded-full px-3 py-1.5 text-sm font-medium transition",
              pathname === l.href
                ? "bg-ink text-white"
                : "bg-white text-ink-muted ring-1 ring-slate-200 hover:text-ink"
            )}
          >
            {l.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}