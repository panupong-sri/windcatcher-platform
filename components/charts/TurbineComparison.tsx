import type { TurbineAtSite } from "@/lib/types";
import { ChartCard, INK, ticksTo } from "./chartKit";

/** Every catalog turbine in this site's wind, best capacity factor first. */
export function TurbineComparison({ turbines }: { turbines: TurbineAtSite[] }) {
  const ticks = ticksTo(Math.max(...turbines.map((t) => t.capacityFactorPct)));
  const top = ticks[ticks.length - 1];
  return (
    <ChartCard
      title="Other turbines at this site"
      hint="Capacity factor: energy as a share of running at full power all year. Each turbine stands at its own hub height, and taller ones meet stronger wind. Cost is not included, and neither is whether a turbine is built for wind this strong."
    >
      <ul className="space-y-3">
        {turbines.map((t, i) => (
          <li key={i} className="grid grid-cols-1 gap-x-4 gap-y-1 text-xs sm:grid-cols-[15rem_1fr_11rem] sm:items-center">
            <span className={t.chosen ? "font-semibold break-words text-ink-900" : "break-words text-ink-600"}>
              {t.label}
              {t.chosen && " (your choice)"}
            </span>
            <span className="flex items-center gap-2">
              <span className="h-4 rounded-r" style={{ width: `${(t.capacityFactorPct / top) * 80}%`, backgroundColor: t.chosen ? INK.wind : INK.axis }} />
              <span className="font-mono text-ink-900">{t.capacityFactorPct.toFixed(1)}%</span>
            </span>
            <span className="font-mono text-ink-600 sm:text-right">
              {`${t.aepGwh.toLocaleString("en", { maximumSignificantDigits: 3 })} GWh/yr, hub ${t.hubHeightM} m`}
            </span>
          </li>
        ))}
      </ul>
    </ChartCard>
  );
}
