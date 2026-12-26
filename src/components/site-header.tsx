"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/", label: "Practice" },
  { href: "/progress", label: "Progress" },
  { href: "/method", label: "Method" },
];

export function SiteHeader() {
  /** The published copy ends its addresses with a slash. */
  const pathname = usePathname().replace(/(.)\/$/, "$1");

  return (
    <header className="border-b border-border/80">
      <div className="mx-auto navbar flex max-w-6xl flex-wrap items-center justify-between gap-x-2 gap-y-2 px-4 py-4">
        <Link href="/" className="font-medium text-[1.7rem] leading-none tracking-tight">
          Cadence
        </Link>
        <nav className="flex items-center gap-1 text-sm" aria-label="Primary">
          {LINKS.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex items-center rounded-full px-2 py-1.5 sm:px-3 pointer-coarse:min-h-11",
                  active ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
