"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const PANELS = [
  { href: "/", label: "Atlas" },
  { href: "/turbine", label: "Single Turbine" },
  { href: "/farm", label: "Wind Farm Design" },
  { href: "/financial", label: "Financial" },
  { href: "/wiki", label: "Wiki" },
];

export function ModuleNav() {
  const pathname = usePathname();
  const dark = pathname === "/";

  const row = useRef<HTMLElement>(null);

  // On phones the row scrolls sideways, so bring the open page's link into view.
  useEffect(() => {
    const nav = row.current;
    const link = nav?.querySelector<HTMLElement>("[aria-current]");
    if (nav && link) nav.scrollLeft = link.offsetLeft - (nav.clientWidth - link.offsetWidth) / 2;
  }, [pathname]);

  return (
    <nav
      ref={row}
      aria-label="Pages"
      className="relative flex items-center gap-1 md:max-lg:gap-0 max-sm:-mx-4 max-sm:w-screen max-sm:overflow-x-auto max-sm:px-4 max-sm:[scrollbar-width:none] sm:flex-wrap"
    >
      {PANELS.map((p) => {
        const active = p.href === "/" ? pathname === p.href : pathname.startsWith(p.href);
        return (
          <Link
            key={p.href}
            href={p.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "shrink-0 border px-3 py-1.5 md:max-lg:px-2 pointer-coarse:py-2.5 font-mono text-xs tracking-wide uppercase transition-colors",
              active
                ? dark
                  ? "border-wind-500 bg-wind-500/15 text-wind-300"
                  : "border-wind-500 bg-wind-50 text-wind-700"
                : dark
                  ? "border-transparent text-haze-300 hover:text-wind-300"
                  : "border-transparent text-ink-600 hover:text-wind-700"
            )}
          >
            {p.label}
          </Link>
        );
      })}
    </nav>
  );
}
