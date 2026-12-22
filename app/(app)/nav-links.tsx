"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/dashboard", label: "Applications", match: ["/dashboard", "/applications"] },
  { href: "/settings", label: "Settings", match: ["/settings"] },
];

export function NavLinks() {
  return <NavLinkList pathname={usePathname()} />;
}

/** Same links without an active state: the prerendered fallback until the URL is known. */
export function StaticNavLinks() {
  return <NavLinkList pathname="" />;
}

function NavLinkList({ pathname }: { pathname: string }) {
  return (
    <nav aria-label="Main" className="flex items-center gap-1">
      {LINKS.map((link) => {
        const active = link.match.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
              active
                ? "bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100"
                : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
