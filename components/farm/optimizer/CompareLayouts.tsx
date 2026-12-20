"use client";

import { useEffect, useMemo, useState } from "react";
import { ChartCard, Readout } from "@/components/charts/chartKit";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { Button } from "@/components/ui/button";
import { ApiClientError, studySpacing } from "@/lib/apiClient";
import {
  allowedOptions, byLimit, cents, km2, landInsight, limitInsight, PATTERN_COLOR, PATTERN_NAMES, PATTERNS, patternInsight, patternText, spacingInsight,
  type Design,
} from "@/lib/optimizer";
import { useWindCatcherStore } from "@/lib/store";
import { toMetres } from "@/lib/sitePolygon";
import type { LayoutOption, SpacingStudy } from "@/lib/types";
import { CapacityChart } from "./CapacityChart";
import { useApply, useDesigns } from "./CompareTurbines";
import { OptionChart, useHover } from "./OptionChart";
import { SpacingMap, TurnChart } from "./StudyCharts";

/** Why this layout: what spacing, layout type, angle and the limit each do. */
export function CompareLayouts() {
  const viewed = useDesigns()?.viewed;
  if (!viewed?.option) return null;
  if (viewed.candidate.search.options.length < 2)
    return <AnnotatedCard className="text-sm text-ink-600">One turbine alone has no wakes, so there is nothing to compare here.</AnnotatedCard>;
  return <Charts viewed={viewed} option={viewed.option} />;
}

function Charts({ viewed, option }: { viewed: Design; option: LayoutOption }) {
  const { goal, siteMode, farm, setViewedOption } = useWindCatcherStore();
  const { use, busy, error } = useApply();
  const [hover, setHover] = useHover();
  const drawn = siteMode === "polygon";
  const { search, label } = viewed.candidate;
  const options = allowedOptions(search.options, goal.maxRatio, drawn);
  const hidden = search.options.length - options.length;
  const alone = search.count * search.oneGwh;
  const energy = (o: LayoutOption) => alone * (1 - o.lossPct / 100);
  const used = farm.layout === option.layout;
  const shared = { options, chosen: option, hover, onHover: setHover, onPick: (o: LayoutOption) => setViewedOption(viewed.id, o) };
  const describe = (o: LayoutOption) => `${PATTERN_NAMES[o.pattern]} at ${o.spacingD}D: ${o.lossPct.toFixed(1)}% loss, ${energy(o).toFixed(1)} GWh a year on ${km2(o.landKm2)}. Click to choose it.`;
  const byType = patternInsight(option, options);

  return (
    <div className="space-y-6">
      <AnnotatedCard accent="wind" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <AnnotationLabel>Layout on screen</AnnotationLabel>
          <p className="mt-1 text-sm font-medium text-ink-900">{`${search.count} × ${label}: ${patternText(option)}`}</p>
          <p className="text-xs text-ink-600">{`${option.lossPct.toFixed(1)}% wake loss, ${viewed.netGwh.toFixed(1)} GWh a year, ${km2(option.landKm2)}, ${cents(viewed.cost)} per kWh`}</p>
          {viewed.note && <p className="mt-1 text-xs text-negative">{viewed.note}</p>}
        </div>
        <Button type="button" disabled={busy || used} onClick={() => use(viewed)}>
          {used ? "In use: go on to Step 5" : busy ? "Loading…" : "Use this layout"}
        </Button>
        {error && <p role="alert" className="w-full text-sm text-negative">{error}</p>}
      </AnnotatedCard>

      <Legend options={options} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ChartCard title="Land against energy" hint="Every layout found for this turbine, each at its best angle. Click a point to look at that layout.">
          <OptionChart
            {...shared}
            x={(o) => o.landKm2}
            y={energy}
            xLabel="Land used, km²"
            yLabel="energy, GWh a year"
            limit={{ value: alone * (1 - goal.lossLimit / 100), label: `${goal.lossLimit}% wake loss` }}
            height={300}
            label={landInsight(viewed, options)}
          />
          <Readout>{hover ? describe(hover) : landInsight(viewed, options)}</Readout>
        </ChartCard>
        <ChartCard title="Spacing" hint="Spacing is the side of the square of land each turbine gets, in rotor diameters (D).">
          <OptionChart
            {...shared}
            x={(o) => o.spacingD}
            y={(o) => o.lossPct}
            fromZero
            xLabel="Spacing, D"
            yLabel="wake loss, %"
            limit={{ value: goal.lossLimit, label: `Your limit, ${goal.lossLimit}%` }}
            height={150}
            label={spacingInsight(option, options)}
          />
          <OptionChart {...shared} x={(o) => o.spacingD} y={(o) => o.landKm2} fromZero xLabel="Spacing, D" yLabel="land, km²" height={105} label="Land used by spacing" />
          <Readout>{hover ? describe(hover) : `${spacingInsight(option, options)}${byType ? ` ${byType}` : ""}`}</Readout>
        </ChartCard>
      </div>
      {hidden > 0 && (
        <p className="text-xs text-ink-600">{`${hidden} long, narrow layouts, such as single rows, are left out because their longest side is over ${goal.maxRatio} times the shortest. Change this in Step 2 under Adjust assumptions.`}</p>
      )}

      <Study viewed={viewed} option={option} />
      {drawn && viewed.candidate.limit && <CapacityChart limit={viewed.candidate.limit} label={label} lossLimit={goal.lossLimit} />}
      {goal.targetMw !== null && <LimitTable targetMw={goal.targetMw} />}
      <OptionTable options={options} chosen={option} energy={energy} onPick={shared.onPick} />
    </div>
  );
}

function Legend({ options }: { options: LayoutOption[] }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-700">
      {PATTERNS.filter((p) => options.some((o) => o.pattern === p)).map((p) => (
        <li key={p} className="flex items-center gap-1.5">
          <span className="h-0.5 w-4" style={{ backgroundColor: PATTERN_COLOR[p] }} />
          {PATTERN_NAMES[p]}
        </li>
      ))}
    </ul>
  );
}

/** Farms this big take a while, so the visitor starts them. */
const ASK_ABOVE = 30;

function Study({ viewed, option }: { viewed: Design; option: LayoutOption }) {
  const { location, siteMode, corners, years, goal, foundWith } = useWindCatcherStore();
  const { count } = viewed.candidate.search;
  const drawn = siteMode === "polygon";
  const atSea = goal.depthM != null;
  const key = `${viewed.id} ${option.pattern} ${option.spacingD} ${option.turnDeg}`;
  const [asked, setAsked] = useState<string | null>(null);
  const [got, setGot] = useState<{ key: string; study?: SpacingStudy; error?: string } | null>(null);
  const go = count <= ASK_ABOVE || asked === key;

  const params = useMemo(
    () =>
      location && foundWith
        ? {
            lat: location.lat, lon: location.lon, years, ...foundWith, atSea,
            turbine: viewed.candidate.selection,
            setbackTips: goal.setbackTips,
            boundary: drawn ? toMetres(corners, location) : undefined,
            pattern: option.pattern, spacingD: option.spacingD, turnDeg: option.turnDeg, count,
          }
        : null,
    [location, foundWith, years, atSea, viewed.candidate.selection, goal.setbackTips, drawn, corners, option, count],
  );

  useEffect(() => {
    if (!go || !params) return;
    const stop = new AbortController();
    // Wait a moment, in case the visitor is still clicking through layouts.
    const timer = setTimeout(() => {
      studySpacing(params, stop.signal)
        .then((study) => setGot({ key, study }))
        .catch((e) => !stop.signal.aborted && setGot({ key, error: e instanceof ApiClientError ? e.message : "These charts could not be calculated." }));
    }, 400);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [go, params, key]);

  if (got?.key === key && got.error) return <p role="alert" className="text-sm text-negative">{got.error}</p>;
  if (got?.key !== key || !got.study)
    return (
      <AnnotatedCard dashed className="text-center text-sm text-ink-600">
        {go ? (
          <span role="status">Trying other distances and angles for this layout…</span>
        ) : (
          <>
            <p className="mb-3">{`With ${count} turbines, trying other distances and angles can take up to a minute.`}</p>
            <Button type="button" size="sm" variant="outline" onClick={() => setAsked(key)}>
              Show the row spacing and angle charts
            </Button>
          </>
        )}
      </AnnotatedCard>
    );
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {got.study.cells && <SpacingMap study={got.study} option={option} limit={goal.lossLimit} drawn={drawn} />}
      <TurnChart study={got.study} option={option} limit={goal.lossLimit} />
    </div>
  );
}

const CELL = "px-2 py-2 text-left";

function LimitTable({ targetMw }: { targetMw: number }) {
  const { candidates, goal, siteMode } = useWindCatcherStore();
  const rows = byLimit(candidates ?? [], { ...goal, targetMw }, siteMode === "polygon");
  return (
    <ChartCard title="If you accept more or less wake loss" hint="The recommended design, over all turbines, at other limits. Costs don't include the price of land, so a lower limit can look cheaper.">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[36rem] text-xs text-ink-700">
          <thead className="text-ink-500">
            <tr>
              {["Limit", "Turbines", "Layout", "Loss", "Land", "Cost per kWh"].map((h) => (
                <th key={h} scope="col" className={`${CELL} font-medium`}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ limit, best }) => (
              <tr key={limit} className={limit === goal.lossLimit ? "border-t border-paper-100 bg-wind-50" : "border-t border-paper-100"}>
                <th scope="row" className={`${CELL} font-mono font-semibold text-ink-900`}>{`${limit}%`}</th>
                {best ? (
                  <>
                    <td className={CELL}>{`${best.candidate.search.count} × ${best.candidate.label}`}</td>
                    <td className={CELL}>{patternText(best.option!)}</td>
                    <td className={`${CELL} font-mono`}>{`${best.option!.lossPct.toFixed(1)}%`}</td>
                    <td className={`${CELL} font-mono`}>{km2(best.option!.landKm2)}</td>
                    <td className={`${CELL} font-mono`}>{cents(best.cost)}</td>
                  </>
                ) : (
                  <td colSpan={5} className={`${CELL} text-ink-500`}>No design stays under this limit.</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-ink-600">{limitInsight(rows, goal.lossLimit)}</p>
    </ChartCard>
  );
}

function OptionTable({ options, chosen, energy, onPick }: { options: LayoutOption[]; chosen: LayoutOption; energy: (o: LayoutOption) => number; onPick: (o: LayoutOption) => void }) {
  return (
    <details>
      <summary className="cursor-pointer text-sm text-blueprint-600">{`Show all ${options.length} layouts as a table`}</summary>
      <div className="mt-3 max-h-96 overflow-auto border border-paper-200">
        <table className="w-full min-w-[34rem] text-xs text-ink-700">
          <thead className="sticky top-0 bg-paper-50 text-ink-500">
            <tr>
              {["Layout", "Turned", "Loss", "Energy", "Land", ""].map((h, i) => (
                <th key={i} scope="col" className={`${CELL} font-medium`}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {options.map((o) => (
              <tr key={`${o.pattern}${o.spacingD}`} className={o === chosen ? "border-t border-paper-100 bg-wind-50" : "border-t border-paper-100"}>
                <td className={CELL}>{patternText(o)}</td>
                <td className={`${CELL} font-mono`}>{`${o.turnDeg}°`}</td>
                <td className={`${CELL} font-mono`}>{`${o.lossPct.toFixed(1)}%`}</td>
                <td className={`${CELL} font-mono`}>{`${energy(o).toFixed(1)} GWh`}</td>
                <td className={`${CELL} font-mono`}>{km2(o.landKm2)}</td>
                <td className={CELL}>
                  <button type="button" aria-pressed={o === chosen} onClick={() => onPick(o)} className="text-blueprint-600 underline underline-offset-2">
                    {o === chosen ? "On screen" : "View"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
