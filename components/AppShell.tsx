"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Wind } from "lucide-react";
import { ApiWarmup } from "@/components/ApiWarmup";
import { ModuleNav } from "@/components/ModuleNav";
import { SiteFooter } from "@/components/SiteFooter";
import { cn } from "@/lib/utils";

export function AppShell({ children }: { children: React.ReactNode }) {
  // The Atlas is the only dark, full-width page.
  const atlas = usePathname() === "/atlas";
  return (
    <div className={cn("flex min-h-screen flex-col pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]", atlas && "bg-night-950 text-haze-100")}>
      <ApiWarmup />
      <header
        className={cn(
          "sticky top-0 z-[1001] border-b backdrop-blur pt-[env(safe-area-inset-top)]",
          atlas ? "border-night-700 bg-night-950/95" : "border-paper-200 bg-paper-0/90",
        )}
      >
        <div
          className="mx-auto flex min-h-16 max-w-[1480px] flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2 sm:gap-y-2 sm:px-6"
        >
          <Link
            href="/"
            className={cn("flex items-center gap-2 font-heading text-lg font-semibold", atlas ? "text-haze-100" : "text-ink-900")}
          >
            <span
              className={cn(
                "flex h-8 w-8 items-center justify-center border-2 border-wind-500",
                atlas ? "text-wind-300" : "text-wind-600",
              )}
            >
              <Wind className="h-4 w-4" strokeWidth={2.5} />
            </span>
            WindCatcher
          </Link>
          <ModuleNav />
        </div>
      </header>
      {atlas ? (
        <main className="flex-1">{children}</main>
      ) : (
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">{children}</main>
      )}
      <SiteFooter dark={atlas} />
    </div>
  );
}
