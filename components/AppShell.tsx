import Link from "next/link";
import { Wind } from "lucide-react";
import { ApiWarmup } from "@/components/ApiWarmup";
import { ModuleNav } from "@/components/ModuleNav";
import { SiteFooter } from "@/components/SiteFooter";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]">
      <ApiWarmup />
      <header className="sticky top-0 z-[1001] border-b border-paper-200 bg-paper-0/90 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex min-h-16 max-w-[1480px] flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2 sm:gap-y-2 sm:px-6">
          <Link href="/" className="flex items-center gap-2 font-heading text-lg font-semibold text-ink-900">
            <span className="flex h-8 w-8 items-center justify-center border-2 border-wind-500 text-wind-600">
              <Wind className="h-4 w-4" strokeWidth={2.5} />
            </span>
            WindCatcher
          </Link>
          <ModuleNav />
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">{children}</main>
      <SiteFooter />
    </div>
  );
}
