import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const link = "text-blueprint-600 underline-offset-2 hover:underline in-data-dark:text-haze-100 in-data-dark:underline in-data-dark:hover:text-white";

function Out({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener" className={link}>
      {children}
    </a>
  );
}

function Title({ children }: { children: ReactNode }) {
  return <span className="mr-2 font-mono text-[11px] tracking-wide text-ink-900 uppercase in-data-dark:text-wind-300">{children}</span>;
}

function Pair({ children }: { children: [ReactNode, ReactNode] }) {
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <span>{children[0]}</span>
      <span aria-hidden className="max-lg:hidden">
        ·
      </span>
      <span>{children[1]}</span>
    </p>
  );
}

/** Credits for every page. */
export function SiteFooter({ dark = false }: { dark?: boolean }) {
  return (
    <footer
      data-dark={dark || undefined}
      className={cn("border-t pb-[env(safe-area-inset-bottom)]", dark ? "border-night-700 text-haze-300" : "border-paper-200 bg-paper-50 text-ink-600")}
    >
      <div className="mx-auto max-w-[1480px] space-y-3 px-4 py-8 text-sm leading-relaxed sm:px-6">
        <p>
          <Title>Simulation engine</Title>
          <Out href="https://topfarm.pages.windenergy.dtu.dk/PyWake/">PyWake</Out>
          {" — "}
          Pedersen, M.M., Meyer Forsting, A., van der Laan, P., Riva, R., Alcayaga Romàn, L.A., Criado Risco, J.,
          Friis-Møller, M., Quick, J., Christiansen, J.P.S., Rodrigues, R.V., Olsen, B.T., &amp; Réthoré, P.-E. (2023).{" "}
          <em>PyWake: An open-source wind farm simulation tool.</em>
          {" DTU Wind, Technical University of Denmark. "}
          <Out href="https://doi.org/10.5281/zenodo.6806136">doi:10.5281/zenodo.6806136</Out>
        </p>
        <Pair>
          <>
            <Title>Wind data</Title>
            <Out href="https://open-meteo.com/">Weather data by Open-Meteo.com</Out>
            {" ("}
            <Out href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Out>
            {"), from ECMWF's IFS weather model, extrapolated here to hub height. Day and night charts: Copernicus ERA5"}
          </>
          <>
            <Title>Turbine data</Title>
            <Out href="https://topfarm.pages.windenergy.dtu.dk/PyWake/">PyWake example turbines, DTU Wind</Out>
          </>
        </Pair>
        <Pair>
          <>
            <Title>Platform developer</Title>
            <Out href="https://github.com/panupong-sri">Panupong Srisuthankul</Out>
            {" — "}
            <Out href="https://github.com/panupong-sri/windcatcher-platform">Source code on GitHub</Out>
          </>
          <a href="/licenses.txt" className={link}>
            Software licences
          </a>
        </Pair>
      </div>
    </footer>
  );
}
