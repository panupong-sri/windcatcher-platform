"use client";

import { useEffect, useRef, useState } from "react";
import { useWidth } from "@/components/atlas/ui";
import { INK } from "@/components/charts/chartKit";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { Button } from "@/components/ui/button";
import { ApiClientError, checkModels, improveLayout } from "@/lib/apiClient";
import { outlineProblem } from "@/lib/coordinates";
import { useSearch } from "@/lib/search";
import { toMetres } from "@/lib/sitePolygon";
import { useWindCatcherStore } from "@/lib/store";
import type { LayoutPoint, ModelCheck, OptimizerCase } from "@/lib/types";

const MODEL_NAMES: Record<string, string> = { NOJ: "Jensen", Bastankhah: "Bastankhah", GCL: "Larsen", IEA37Gaussian: "IEA37" };
const MAX_ROUNDS = 15;
/** Stop after this many rounds in a row that gain almost nothing. */
const PATIENCE = 3;
const ALMOST_NOTHING = 0.005;

type Run = {
  home: LayoutPoint[];
  layout: LayoutPoint[];
  loss: number[];
  land: number;
  tries: number;
  running: boolean;
};

/** The request inputs for the design in use. */
function currentCase(): OptimizerCase | null {
  const { location, siteMode, corners, years, ti, goal, farm, turbineSelection } = useWindCatcherStore.getState();
  if (!location || !turbineSelection) return null;
  const drawn = siteMode === "polygon" && corners.length >= 3 && !outlineProblem(corners);
  return {
    lat: location.lat, lon: location.lon, years, ti, atSea: goal.depthM != null, turbine: turbineSelection, wakeModel: farm.wakeModel,
    setbackTips: goal.setbackTips, boundary: drawn ? toMetres(corners, location) : undefined,
  };
}

/** Moves turbines one by one, round after round, and checks the result with every wake model. */
export function ImprovePanel() {
  const { farm, setFarm, siteMode } = useWindCatcherStore();
  const [run, setRun] = useState<Run | null>(null);
  const [whole, setWhole] = useState(false);
  const [check, setCheck] = useState<{ layout: LayoutPoint[]; before: ModelCheck | null; after: ModelCheck } | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stop = useRef<AbortController | null>(null);
  useEffect(() => () => stop.current?.abort(), []);

  // A run belongs to the layout it left behind; an edit by hand ends it.
  const mine = run && run.layout === farm.layout ? run : null;
  const running = mine?.running ?? false;
  useEffect(() => {
    useSearch.setState({ improving: running });
    return () => useSearch.setState({ improving: false });
  }, [running]);
  const message = (e: unknown) => setError(e instanceof ApiClientError ? e.message : "The calculation failed. Try again.");

  async function compare(layout: LayoutPoint[], home: LayoutPoint[] | null) {
    const params = currentCase();
    if (!params) return setError("Choose a location in Step 1 first.");
    setChecking(true);
    setError(null);
    try {
      const after = await checkModels({ ...params, layout });
      const before = home ? await checkModels({ ...params, layout: home }) : null;
      setCheck({ layout, before, after });
    } catch (e) {
      message(e);
    } finally {
      setChecking(false);
    }
  }

  async function start() {
    const params = currentCase();
    if (!params) return setError("Choose a location in Step 1 first.");
    const abort = new AbortController();
    stop.current = abort;
    setError(null);
    const home = farm.layout;
    let now: Run = { home, layout: home, loss: [], land: 0, tries: 0, running: true };
    setRun(now);
    let flat = 0;
    const same = () => {
      const at = useWindCatcherStore.getState();
      const next = currentCase();
      return at.farm.layout === now.layout && JSON.stringify(next) === JSON.stringify(params);
    };
    try {
      for (let round = 0; round < MAX_ROUNDS && flat < PATIENCE; round++) {
        const got = await improveLayout({ ...params, layout: now.layout, home, wholeSite: whole, round }, abort.signal);
        if (abort.signal.aborted) break;
        if (!same()) {
          setError("The design changed, so the improvement stopped.");
          break;
        }
        flat = got.startLossPct - got.lossPct < ALMOST_NOTHING ? flat + 1 : 0;
        const layout = got.kept ? got.layout : now.layout;
        now = { ...now, layout, loss: [...(now.loss.length ? now.loss : [got.startLossPct]), got.lossPct], land: got.landKm2, tries: now.tries + got.tries };
        if (got.kept) setFarm({ layout });
        setRun(now);
      }
    } catch (e) {
      if (!abort.signal.aborted) message(e);
    }
    setRun({ ...now, running: false });
    if (now.layout !== home && same()) compare(now.layout, home);
  }

  const count = farm.layout.length;
  const [first, last] = mine?.loss.length ? [mine.loss[0], mine.loss[mine.loss.length - 1]] : [0, 0];
  const changed = mine && mine.layout !== mine.home;
  const shown = check?.layout === farm.layout ? check : null;

  return (
    <AnnotatedCard accent="wind" className="space-y-4">
      <div>
        <AnnotationLabel>Improve turbine by turbine</AnnotationLabel>
        <p className="mt-1 text-sm text-ink-600">
          Moves one turbine at a time and keeps each move that makes more energy. Turbines stay at least 3 rotor diameters apart and inside the farm&apos;s current outline, so it needs no more land. Small farms gain most; with dozens of turbines a good grid is already close to the best.
        </p>
      </div>
      {siteMode === "polygon" && (
        <label className="flex items-start gap-2 text-xs text-ink-700">
          <input type="checkbox" checked={whole} disabled={running} onChange={(e) => setWhole(e.target.checked)} className="mt-0.5 accent-wind-700" />
          <span>Let turbines use the whole drawn site. This makes more energy but uses more land.</span>
        </label>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {running ? (
          <Button type="button" variant="outline" onClick={() => { stop.current?.abort(); setRun((r) => r && { ...r, running: false }); }}>
            Stop and keep the best so far
          </Button>
        ) : (
          <Button type="button" disabled={count < 3 || checking} onClick={start}>
            {changed ? "Try to improve more" : "Improve the layout"}
          </Button>
        )}
        {!running && changed && (
          <Button type="button" variant="outline" onClick={() => setFarm({ layout: mine.home })}>
            Undo
          </Button>
        )}
        {!running && (
          <Button type="button" variant="outline" disabled={!count || checking} onClick={() => compare(farm.layout, changed ? mine.home : null)}>
            {checking ? "Checking…" : "Check with all four wake models"}
          </Button>
        )}
        {count < 3 && <span className="text-xs text-ink-600">Needs at least 3 turbines.</span>}
      </div>
      {mine && (mine.loss.length > 0 || running) && (
        <div>
          <p role="status" className="text-sm text-ink-900">
            {!mine.loss.length
              ? "Trying the first moves…"
              : changed
                ? `Wake loss went from ${first.toFixed(2)}% to ${last.toFixed(2)}% after ${mine.tries.toLocaleString("en")} moves tried${running ? " so far" : ""}. Land used: ${mine.land.toFixed(2)} km².`
                : running
                  ? `No better place found yet, after ${mine.tries.toLocaleString("en")} moves tried.`
                  : "No move helped, so the layout stays as it is."}
          </p>
          {mine.loss.length > 1 && <LossLine loss={mine.loss} />}
        </div>
      )}
      {shown && <CheckTable check={shown} />}
      {error && <p role="alert" className="text-sm text-negative">{error}</p>}
    </AnnotatedCard>
  );
}

const H = 84;
const PAD = { left: 46, right: 56, y: 12 };

/** Loss after each round. */
function LossLine({ loss }: { loss: number[] }) {
  const [ref, width] = useWidth(480);
  const [low, high] = [Math.min(...loss), Math.max(...loss)];
  const x = (i: number) => PAD.left + (i / Math.max(loss.length - 1, 1)) * (width - PAD.left - PAD.right);
  const y = (v: number) => PAD.y + (1 - (v - low) / (high - low || 1)) * (H - 2 * PAD.y);
  const end = loss.length - 1;
  return (
    <div ref={ref} className="mt-2 max-w-xl">
      <svg width={width} height={H + 16} role="img" aria-label={`Wake loss after each round, from ${loss[0].toFixed(2)}% to ${loss[end].toFixed(2)}%`} className="block">
        <path d={`M${loss.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("L")}`} fill="none" stroke={INK.power} strokeWidth={2} strokeLinejoin="round" />
        {loss.map((v, i) => (
          <circle key={i} cx={x(i)} cy={y(v)} r={3.5} fill={INK.power} stroke="#fff" strokeWidth={1.5}>
            <title>{i ? `Round ${i}: ${v.toFixed(2)}%` : `Start: ${v.toFixed(2)}%`}</title>
          </circle>
        ))}
        <text x={x(0) - 8} y={y(loss[0])} textAnchor="end" dominantBaseline="central" fontSize={10} fill={INK.text}>{`${loss[0].toFixed(2)}%`}</text>
        <text x={x(end) + 8} y={y(loss[end])} dominantBaseline="central" fontSize={10} fill={INK.strong}>{`${loss[end].toFixed(2)}%`}</text>
        <text x={x(0)} y={H + 12} fontSize={10} fill={INK.text}>Start</text>
        <text x={x(end)} y={H + 12} textAnchor="end" fontSize={10} fill={INK.text}>{`Round ${end}`}</text>
      </svg>
    </div>
  );
}

function CheckTable({ check: { before, after } }: { check: { before: ModelCheck | null; after: ModelCheck } }) {
  const ids = Object.keys(after);
  const values = ids.map((id) => after[id]);
  const worse = before ? ids.filter((id) => after[id] > before[id]) : [];
  const [low, high] = [Math.min(...values).toFixed(1), Math.max(...values).toFixed(1)];
  const spread = low === high ? `All four models put the loss at ${low}%.` : `The four models put the loss between ${low}% and ${high}%.`;
  return (
    <div>
      <table className="w-full max-w-xl text-xs text-ink-700">
        <caption className="sr-only">Wake loss by wake model</caption>
        <thead className="text-ink-500">
          <tr>
            <th scope="col" className="py-1.5 text-left font-medium">Wake model</th>
            {before && <th scope="col" className="py-1.5 text-right font-medium">Before</th>}
            <th scope="col" className="py-1.5 text-right font-medium">{before ? "After" : "Wake loss"}</th>
          </tr>
        </thead>
        <tbody className="font-mono">
          {ids.map((id) => (
            <tr key={id} className="border-t border-paper-100">
              <th scope="row" className="py-1.5 text-left font-sans font-normal">{MODEL_NAMES[id] ?? id}</th>
              {before && <td className="py-1.5 text-right">{`${before[id].toFixed(1)}%`}</td>}
              <td className="py-1.5 text-right text-ink-900">{`${after[id].toFixed(1)}%`}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-ink-600">
        {before
          ? worse.length
            ? `${spread} ${worse.map((id) => MODEL_NAMES[id] ?? id).join(" and ")} would lose more with the new layout, so the gain is uncertain.`
            : `${spread} None of them finds the new layout worse.`
          : spread}
      </p>
    </div>
  );
}
