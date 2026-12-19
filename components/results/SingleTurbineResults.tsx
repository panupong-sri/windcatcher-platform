import { AepByWsChart } from "@/components/charts/AepByWsChart";
import { AepByWdChart } from "@/components/charts/AepByWdChart";
import type { SimulateResponse, TurbineSpec } from "@/lib/types";

export function SingleTurbineResults({ result, spec }: { result: SimulateResponse; spec: TurbineSpec }) {
  const aepMwh = result.farmAepGwh * 1000;
  const capacityFactorPct = spec.ratedKw > 0 ? (aepMwh * 1000) / (spec.ratedKw * 8760) * 100 : 0;
  const fullLoadHours = spec.ratedKw > 0 ? (aepMwh * 1000) / spec.ratedKw : 0;

  const tiles = [
    { label: "Annual energy production", value: result.farmAepGwh.toLocaleString(undefined, { maximumFractionDigits: 2 }), unit: "GWh / yr" },
    { label: "Capacity factor", value: capacityFactorPct.toFixed(1), unit: "%", note: "of rated power, all year" },
    { label: "Full-load hours", value: fullLoadHours.toFixed(0), unit: "h / yr" },
    { label: "Rated power", value: spec.ratedKw.toLocaleString(), unit: "kW" },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="border border-paper-200 bg-card p-4">
            <div className="font-mono text-[11px] tracking-wide text-muted-foreground uppercase">{t.label}</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-ink-900">
              {t.value}
              {t.unit && <span className="ml-1 text-sm font-normal text-muted-foreground">{t.unit}</span>}
            </div>
            {t.note && <div className="mt-1 text-xs text-muted-foreground">{t.note}</div>}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <AepByWsChart data={result.aepByWs} />
        <AepByWdChart data={result.aepByWd} />
      </div>
    </div>
  );
}
