import { AepByWsChart } from "@/components/charts/AepByWsChart";
import { AepByWdChart } from "@/components/charts/AepByWdChart";
import { DurationCurve } from "@/components/charts/DurationCurve";
import { MonthHeatmap } from "@/components/charts/MonthHeatmap";
import { MonthlyEnergyChart } from "@/components/charts/MonthlyEnergyChart";
import { TurbineComparison } from "@/components/charts/TurbineComparison";
import { YearTimeline } from "@/components/charts/YearTimeline";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { hourName } from "@/lib/atlas/daily";
import { DIRECTIONS, directionInsight, energyText, MONTHS, siteSummary } from "@/lib/siteInsight";
import type { SimulateResponse, SiteDetails, TurbineSpec } from "@/lib/types";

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
      <p className="text-sm text-ink-600">{densityText(result.resource.airDensity)}</p>
      {result.siteDetails ? (
        <Details result={result} details={result.siteDetails} ratedKw={spec.ratedKw} />
      ) : (
        <div className={PAIR}>
          <AepByWsChart data={result.aepByWs} />
          <AepByWdChart data={result.aepByWd} />
        </div>
      )}
    </div>
  );
}

const PAIR = "grid grid-cols-1 gap-6 lg:grid-cols-2";
const STANDARD_DENSITY = 1.225;

function densityText(rho: number) {
  const diff = Math.round(100 * (rho / STANDARD_DENSITY - 1));
  const than = diff === 0 ? "the same as" : `${Math.abs(diff)}% ${diff < 0 ? "below" : "above"}`;
  return `Air density at hub height is ${rho.toFixed(2)} kg/m³, ${than} the standard 1.225. The energy already includes this.`;
}

const HOUR_TICKS = [0, 6, 12, 18, 24].map((at) => ({ at, label: `${String(at).padStart(2, "0")}:00` }));
const DIRECTION_TICKS = [0, 2, 4, 6, 8, 10, 12, 14].map((at) => ({ at, label: DIRECTIONS[at] }));

function Details({ result, details: d, ratedKw }: { result: SimulateResponse; details: SiteDetails; ratedKw: number }) {
  const gap = Math.abs(100 * (1 / d.energyScale - 1));
  const zone = `UTC${d.utcOffsetH < 0 ? "−" : "+"}${Math.abs(d.utcOffsetH)}`;
  return (
    <>
      <AnnotatedCard accent="blueprint">
        <AnnotationLabel className="mb-2 block">This site in short</AnnotationLabel>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-700">
          {siteSummary(d, ratedKw).map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      </AnnotatedCard>
      <div className={PAIR}>
        <MonthHeatmap
          title="Energy by month and hour"
          hint={`Average year. Hours are local solar time (${zone}), when the sun is highest near 12:00.`}
          data={d.monthHourMwh}
          ticks={HOUR_TICKS}
          tickAt="edge"
          format={energyText}
          describe={(m, h) => `${MONTHS[m]}, ${hourName(h)} to ${hourName(h + 1)}`}
          note="Each cell is the energy of that hour, added up over the month."
        />
        <MonthlyEnergyChart monthlyMwh={d.monthlyMwh} years={d.years} />
      </div>
      <YearTimeline daily={d.daily} years={d.years} />
      <div className={PAIR}>
        <MonthHeatmap
          title="Wind direction by month"
          hint="Share of each month's hours with wind from each direction."
          data={d.dirByMonthPct}
          ticks={DIRECTION_TICKS}
          tickAt="middle"
          format={(v) => `${v.toFixed(0)}%`}
          describe={(m, s) => `${MONTHS[m]}, from ${DIRECTIONS[s]}`}
          note={directionInsight(d)}
        />
        <AepByWdChart data={result.aepByWd} />
      </div>
      <div className={PAIR}>
        <DurationCurve duration={d.duration} ratedKw={ratedKw} />
        <AepByWsChart data={result.aepByWs} />
      </div>
      <TurbineComparison turbines={d.comparison} />
      <p className="text-xs text-ink-600">
        {`Annual energy uses a smooth curve fitted to the wind (Weibull). Adding up the real hours gives ${gap < 0.1 ? "the same total" : `${gap.toFixed(1)}% ${d.energyScale < 1 ? "more" : "less"}`}. ` +
          "Energy by month and hour is scaled to match the annual energy. Daily power and the sorted hours are not scaled."}
      </p>
    </>
  );
}
