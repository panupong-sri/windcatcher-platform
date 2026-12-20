"use client";

import { useState } from "react";
import { ChartCard, INK } from "@/components/charts/chartKit";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { Button } from "@/components/ui/button";
import { ApiClientError, getTurbinePresetDetail, previewCustomTurbine } from "@/lib/apiClient";
import { cents, closest, countUnder, design, isCapped, km2, MAX_TURBINES, mwText, rank, reasons, recommend, siteAdvice, spacingText, type Design } from "@/lib/optimizer";
import { findLimits, startSearch, useSearch } from "@/lib/search";
import { toMetres } from "@/lib/sitePolygon";
import { useWindCatcherStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { usesTurbulence } from "../WakeModelSelect";
import { LimitSlider } from "./fields";
import { SitePlan } from "./SitePlan";

/** The designs found, and which one is on screen. */
export function useDesigns() {
  const { candidates, goal, siteMode, viewedId, viewedOption } = useWindCatcherStore();
  if (!candidates) return null;
  const designs = rank(candidates, goal, siteMode === "polygon");
  const best = recommend(designs, goal.targetMw === null);
  const shown = designs.find((d) => d.id === viewedId && d.option) ?? best ?? closest(designs) ?? designs.find((d) => d.option) ?? null;
  const viewed = shown && viewedOption && viewedOption !== shown.option ? design(shown.candidate, goal, siteMode === "polygon", viewedOption) : shown;
  return { designs, best, viewed };
}

export function CompareTurbines() {
  const { goal, setGoal, siteMode, foundWith, farm, ti } = useWindCatcherStore();
  const found = useDesigns();
  const atSea = goal.depthM != null;
  if (!found) return null;
  const { designs, best, viewed } = found;
  const old = foundWith && (foundWith.wakeModel !== farm.wakeModel || (usesTurbulence(farm.wakeModel) && foundWith.ti !== ti));
  return (
    <div className="space-y-6">
      {old && <p role="status" className="text-sm text-ink-900">These layouts were found with another wake model or turbulence. Search again in Step 2 to use the current ones.</p>}
      {siteMode === "polygon" && <SiteRoom designs={designs} best={best} />}
      {!best && <NothingFits designs={designs} />}
      {viewed?.option && <DesignCard design={viewed} best={best} designs={designs} />}
      <AnnotatedCard accent="wind">
        <LimitSlider value={goal.lossLimit} onChange={(lossLimit) => setGoal({ lossLimit })} />
        <p className="mt-2 text-xs text-ink-600">
          {goal.targetMw === null ? "The farm on screen was sized for the limit you searched with. Search again to size it for another." : "Moving this picks again from the layouts already found, so there is no need to search again."}
        </p>
      </AnnotatedCard>
      <Ranking designs={designs} best={best} viewed={viewed} />
      <p className="text-xs text-ink-600">
        {`${siteMode === "polygon" ? "The whole site gets the wind of its centre." : `The ${atSea ? "sea" : "land"} around the point is assumed to be free and open.`} ${
          atSea
            ? "Shipping lanes, reefs and fishing are not considered. Costs are averages for wind farms at sea at your water depth, the same per kW for every turbine size. The distance to shore counts on the Financial page."
            : "Hills, roads, houses and noise are not considered. Costs are estimates by turbine size for wind farms on land, not quotes."
        }`}
      </p>
    </div>
  );
}

/** Puts a design into the layout editor, with its turbine. */
export function useApply() {
  const applyDesign = useWindCatcherStore((s) => s.applyDesign);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function use({ candidate: { selection, label }, option }: Design) {
    setBusy(true);
    setError(null);
    try {
      const { spec, curve } = selection.kind === "preset" ? await getTurbinePresetDetail(selection.name) : await previewCustomTurbine(selection);
      applyDesign(selection, { label, spec, curve }, option!.layout);
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "Could not load the turbine. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return { use, busy, error };
}

/** Fills the site: the same search with the farm size left blank. */
function fillSite() {
  useWindCatcherStore.getState().setGoal({ targetMw: null });
  startSearch();
}

/** How the farm compares with what the drawn site can hold. */
function SiteRoom({ designs, best }: { designs: Design[]; best: Design | null }) {
  const { goal, setGoal } = useWindCatcherStore();
  const { limiting, limitError } = useSearch();
  const advice = siteAdvice(designs, best, goal);

  if (goal.targetMw === null) {
    const at = designs[0]?.candidate.limit?.at;
    if (at === undefined || at === goal.lossLimit) return null;
    return (
      <AnnotatedCard accent="neutral" role="status" className="flex flex-wrap items-center justify-between gap-3 text-sm text-ink-900">
        <span className="min-w-0 flex-1 basis-72">{`These farms were sized for ${at}% wake loss. At ${goal.lossLimit}% the site holds a different number of turbines.`}</span>
        <Button type="button" size="sm" variant="outline" onClick={startSearch}>
          {`Fill the site at ${goal.lossLimit}%`}
        </Button>
      </AnnotatedCard>
    );
  }
  return (
    <AnnotatedCard accent="neutral" role="status" className="space-y-3">
      <AnnotationLabel>What this site can hold</AnnotationLabel>
      {advice ? (
        <>
          <p className="text-sm text-ink-900">{advice.text}</p>
          {(advice.fill || advice.accept !== null) && (
            <div className="flex flex-wrap gap-2">
              {advice.fill && (
                <Button type="button" size="sm" variant="outline" onClick={fillSite}>
                  Design for the most
                </Button>
              )}
              {advice.accept !== null && (
                <Button type="button" size="sm" variant="outline" onClick={() => setGoal({ lossLimit: advice.accept! })}>
                  {`Accept ${advice.accept}% wake loss`}
                </Button>
              )}
            </div>
          )}
        </>
      ) : limiting ? (
        <p className="text-sm text-ink-600">{`Working out the most that fits. Turbine ${limiting.done + 1} of ${limiting.total}: ${limiting.label}`}</p>
      ) : (
        <div className="flex flex-wrap items-center gap-3 text-sm text-ink-600">
          {limitError && <span className="text-negative">{limitError}</span>}
          <Button type="button" size="sm" variant="outline" onClick={findLimits}>
            Work out the most that fits
          </Button>
        </div>
      )}
    </AnnotatedCard>
  );
}

/** Why nothing is recommended. On a drawn site `SiteRoom` says it, once it knows. */
function NothingFits({ designs }: { designs: Design[] }) {
  const { goal, siteMode } = useWindCatcherStore();
  const near = closest(designs);
  if (siteMode === "polygon" && siteAdvice(designs, null, goal)) return null;
  const land = siteMode === "polygon" ? " on this site" : "";
  return (
    <AnnotatedCard accent="neutral" role="status">
      <p className="text-sm text-ink-900">
        {near
          ? `No design keeps the wake loss under ${goal.lossLimit}%${land}. The closest is ${near.candidate.label}, at ${near.option!.lossPct.toFixed(1)}%.${goal.targetMw === null ? "" : " Accept more loss, build fewer MW or use more space."}`
          : goal.targetMw !== null && designs.some((d) => d.problem === "noRoom")
            ? `This site is too small for ${mwText(goal.targetMw)}, even with turbines 3 rotor diameters apart.`
            : "No turbine meets every rule. The table below says why."}
      </p>
    </AnnotatedCard>
  );
}

function DesignCard({ design, best, designs }: { design: Design; best: Design | null; designs: Design[] }) {
  const { goal, siteMode, corners, location, farm, setViewedId } = useWindCatcherStore();
  const option = design.option!;
  const { candidate } = design;
  const { search } = candidate;
  const won = best?.id === design.id && best.option === option;
  const used = farm.layout === option.layout;

  const { use, busy, error } = useApply();
  const tiles = [
    ["Power cost", cents(design.cost), "per kWh"],
    ["Energy", design.netGwh.toFixed(design.netGwh < 100 ? 1 : 0), "GWh / yr"],
    ["Wake loss", option.lossPct.toFixed(1), "%"],
    [goal.depthM != null ? "Sea area" : "Land used", option.landKm2.toFixed(2), "km²"],
    ["Capacity factor", design.cf.toFixed(1), "%"],
    ["Farm size", String(Number(search.mw.toFixed(1))), "MW"],
  ];

  return (
    <AnnotatedCard accent="wind" className="space-y-4">
      <div>
        <AnnotationLabel>{won ? "Recommended design" : "You are looking at"}</AnnotationLabel>
        <h3 className="mt-1 font-heading text-xl font-semibold text-ink-900">{`${search.count} × ${candidate.label}`}</h3>
        <p className="mt-0.5 text-sm text-ink-600">{`${spacingText(option, search.spec.rotorDiameterM)}, turned ${option.turnDeg}° clockwise. With its setback the farm covers ${(option.longM / 1000).toFixed(1)} × ${(option.shortM / 1000).toFixed(1)} km.`}</p>
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="space-y-4">
          <dl className="grid grid-cols-2 gap-px border border-paper-200 bg-paper-200 sm:grid-cols-3">
            {tiles.map(([label, value, unit]) => (
              <div key={label} className="bg-card p-3">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="mt-1 font-mono text-lg font-semibold text-ink-900">
                  {value}
                  <span className="ml-1 text-xs font-normal text-muted-foreground">{unit}</span>
                </dd>
              </div>
            ))}
          </dl>
          {won ? (
            <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-700">
              {reasons(design, designs, goal).map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          ) : (
            design.note && <p className="text-sm text-negative">{design.note}</p>
          )}
        </div>
        <SitePlan option={option} diameterM={search.spec.rotorDiameterM} boundary={siteMode === "polygon" && location ? toMetres(corners, location) : null} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" disabled={busy || used} onClick={() => use(design)}>
          {used ? "In use: go on to Step 5" : busy ? "Loading…" : "Use this design"}
        </Button>
        {!won && best && (
          <Button type="button" variant="outline" onClick={() => setViewedId(null)}>
            Back to the recommended design
          </Button>
        )}
        {farm.layout.length > 0 && !used && <span className="text-xs text-ink-600">This replaces the turbine and layout in Step 5.</span>}
      </div>
      {error && (
        <p role="alert" className="text-sm text-negative">
          {error}
        </p>
      )}
    </AnnotatedCard>
  );
}

const SORTS = {
  energy: { label: "Energy", value: (d: Design) => -d.netGwh },
  cost: { label: "Power cost", value: (d: Design) => d.cost },
  cf: { label: "Capacity factor", value: (d: Design) => -d.cf },
  land: { label: "Land", value: (d: Design) => d.option?.landKm2 ?? Infinity },
} as const;

/** The most MW of this turbine the site holds. */
function upTo({ candidate: { limit } }: Design, lossLimit: number): string {
  const count = countUnder(limit!, lossLimit);
  const mw = mwText((count * limit!.ratedKw) / 1000);
  return isCapped(count) ? `site holds ${mw} or more (${MAX_TURBINES} turbines)` : `site holds up to ${mw}`;
}

function Ranking({ designs, best, viewed }: { designs: Design[]; best: Design | null; viewed: Design | null }) {
  const setViewedId = useWindCatcherStore((s) => s.setViewedId);
  const { goal, siteMode } = useWindCatcherStore();
  const fill = goal.targetMw === null;
  const [chosen, setSort] = useState<keyof typeof SORTS | null>(null);
  const sort = chosen ?? (fill ? "energy" : "cost");
  const value = SORTS[sort].value;
  const usable = designs.filter((d) => !d.problem).sort((a, b) => value(a) - value(b));
  const rest = designs.filter((d) => d.problem);
  const bar = (d: Design) => (fill ? d.netGwh : d.cost);
  const top = Math.max(...usable.map(bar), 0.01);
  return (
    <ChartCard
      title={fill ? "Every turbine at its largest farm" : "Every turbine at its best layout"}
      hint={`${fill ? "Each turbine fills the site up to the wake loss limit. Bars show energy a year." : "Each turbine gets the smallest layout under the wake loss limit."} Cost per kWh covers building and running the farm, after wakes but before downtime and cable losses. Click a row to see its design.`}
      action={
        <div role="group" aria-label="Sort by" className="flex gap-1.5">
          {(Object.keys(SORTS) as (keyof typeof SORTS)[]).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={sort === key}
              onClick={() => setSort(key)}
              className={cn("border px-2 py-1 text-xs", sort === key ? "border-wind-500 bg-wind-50 text-wind-700" : "border-paper-200 text-ink-600")}
            >
              {SORTS[key].label}
            </button>
          ))}
        </div>
      }
    >
      <ul className="divide-y divide-paper-100">
        {usable.map((d) => (
          <li key={d.id}>
            <button
              type="button"
              aria-pressed={viewed?.id === d.id}
              onClick={() => setViewedId(d.id)}
              className={cn(
                "grid w-full grid-cols-1 gap-x-4 gap-y-1 px-2 py-2.5 text-left text-xs hover:bg-paper-50 sm:grid-cols-[14rem_1fr_15rem] sm:items-center",
                viewed?.id === d.id && "bg-wind-50",
              )}
            >
              <span className={d.id === best?.id ? "font-semibold text-ink-900" : "text-ink-700"}>
                {`${d.candidate.search.count} × ${d.candidate.label}`}
                {d.id === best?.id && " (recommended)"}
              </span>
              <span className="flex items-center gap-2">
                <span className="h-4 rounded-r" style={{ width: `${(bar(d) / top) * 75}%`, backgroundColor: d.id === best?.id ? INK.wind : INK.axis }} />
                <span className="font-mono text-ink-900">{fill ? `${Math.round(d.netGwh)} GWh` : cents(d.cost)}</span>
              </span>
              <span className="font-mono text-ink-600 sm:text-right">
                {fill
                  ? `${mwText(d.candidate.search.mw)}, ${cents(d.cost)}/kWh, loss ${d.option!.lossPct.toFixed(1)}%`
                  : `CF ${d.cf.toFixed(1)}%, ${km2(d.option!.landKm2)}, loss ${d.option!.lossPct.toFixed(1)}%`}
                {!fill && siteMode === "polygon" && d.candidate.limit && <span className="block">{upTo(d, goal.lossLimit)}</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {rest.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-medium text-ink-900">Not recommended here</p>
          <ul className="mt-1 divide-y divide-paper-100">
            {rest.map((d) => (
              <li key={d.id} className="grid grid-cols-1 gap-x-4 gap-y-0.5 px-2 py-2 text-xs text-ink-600 sm:grid-cols-[14rem_1fr_auto] sm:items-center">
                <span>{`${d.candidate.search.count} × ${d.candidate.label}`}</span>
                <span>{d.note}</span>
                {d.option && (
                  <button type="button" onClick={() => setViewedId(d.id)} className="justify-self-start text-blueprint-600 underline underline-offset-2">
                    View
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </ChartCard>
  );
}
