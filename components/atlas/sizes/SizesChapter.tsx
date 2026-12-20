"use client";

import { DELIVERED, INK, LOST } from "@/lib/atlas/color";
import { MODELS, type Rose } from "@/lib/atlas/layout";
import { useSizeStore } from "@/lib/atlas/store";
import { BUDGET, budgetInsight, compare, costsOf, kwhCost, kwhInsight, mwFor, perBudget, SAME_HUB, sizeInsight, whyInsight, type CostBasis, type Result, type SizeFile, type Tower } from "@/lib/atlas/sizes";
import { COST } from "@/lib/atlas/turbineCost";
import { sizesEnding } from "@/lib/atlas/endings";
import { loadSizes, useNearby } from "@/lib/atlas/useWorld";
import { ratedKw, specificPower, type TurbineFile } from "@/lib/atlas/wind";
import { ChapterEnd, ChapterIntro, Choice, Field, Legend, Panel, Slider, Step, TextButton } from "../ui";
import { CostChart } from "./CostChart";

type Props = { file: TurbineFile; roses: Rose[] };

export function SizesChapter(props: Props) {
  const [ref, sizes, failed] = useNearby(loadSizes);
  return (
    <div ref={ref} className="mx-auto max-w-[1480px] border-t border-night-700 px-4 py-12 sm:px-6">
      <ChapterIntro id="sizes" title="One big or many small?">
        Four farms, each built from one size of turbine. First give them all the same power, then the same money, and see what each kWh
        costs in the end.
      </ChapterIntro>
      {sizes ? (
        <Farms {...props} sizes={sizes} />
      ) : (
        <p role={failed ? "alert" : undefined} className="py-40 text-center text-sm text-haze-400">
          {failed ? "The farm data didn't load. Check your connection and reload the page." : "Loading farms…"}
        </p>
      )}
    </div>
  );
}

function Farms({ file, roses, sizes }: Props & { sizes: SizeFile }) {
  const { place, mw, density, tower, model, costBasis, cost: moved, set, setCostBasis, setCost, resetCosts } = useSizeStore();
  const places = roses.filter((r) => r.at100);
  const rose = places.find((r) => r.id === place) ?? places[0];
  const rows = compare(sizes, file, rose, { mw, density, tower, model });
  const start = costsOf(rows, costBasis);
  const cost = costsOf(rows, costBasis, moved);
  const km2 = mw / density;
  const land = `${Number(km2.toFixed(1))} km²`;

  return (
    <>
      <div className="mt-6 flex flex-wrap items-end gap-x-6 gap-y-4">
        <Field label="Wind">
          <Choice label="Wind" value={rose.id} options={places.map((r) => ({ value: r.id, label: r.name }))} onChange={(v) => set({ place: v })} />
        </Field>
        <Field label="Farm">
          <Choice label="Farm" value={String(mw)} options={[...new Set(sizes.farms.map((f) => f.mw))].map((m) => ({ value: String(m), label: `${m} MW` }))} onChange={(v) => set({ mw: Number(v) })} />
        </Field>
        <Field label="Land">
          <Choice label="Land" value={String(density)} options={sizes.densities.map((d) => ({ value: String(d), label: `${Number((mw / d).toFixed(1))} km²` }))} onChange={(v) => set({ density: Number(v) })} />
        </Field>
        <Field label="Towers">
          <Choice<Tower> label="Towers" value={tower} options={[{ value: "own", label: "Each its own" }, { value: "same", label: `All ${SAME_HUB} m` }]} onChange={(v) => set({ tower: v })} />
        </Field>
        <Field label="Wake model">
          <Choice label="Wake model" value={model} options={MODELS.map((m) => ({ value: m.id, label: m.name }))} onChange={(v) => set({ model: v })} />
        </Field>
      </div>

      <Step n={1} title={`Same power: every farm is ${mw} MW`}>
        Which one makes the most energy? Price plays no part yet.
      </Step>
      <div className="mt-4 space-y-4">
        <Panel
          title="The same land, four ways"
          hint={`${mw} MW on ${land}, or ${density} MW/km², seen from above. Circles are the rotors, drawn to scale.`}
        >
          <div className="grid grid-cols-2 gap-x-5 gap-y-6 lg:grid-cols-4">
            {rows.map((r) => (
              <Plot key={r.id} row={r} side={Math.sqrt(km2) * 1000} />
            ))}
          </div>
        </Panel>
        <Panel
          title="Who makes the most?"
          hint={`Energy a year, scaled to exactly ${mw} MW. The full bar is gross, without wakes. The white line spans all four wake models.`}
          insight={sizeInsight(rows, rose.name.split(",")[0])}
        >
          <Energy rows={rows} density={density} />
        </Panel>
        <Panel title="Why?" hint="What changes when the V80 farm is replaced, GWh a year. The three parts add up to the difference." insight={whyInsight(rows, tower)}>
          <Why rows={rows} />
        </Panel>
      </div>

      <Step n={2} title={`Same money: every farm gets $${BUDGET / 1e6} million`}>
        The lower the price, the more turbines the money buys. Which one makes the most energy for it?
      </Step>
      <div className="mt-4 space-y-4">
        <CostChart rows={rows} />
        <Panel
          title={`What does $${BUDGET / 1e6} million buy?`}
          hint={`Drag a price. When it goes up, $${BUDGET / 1e6} million buys fewer MW, so the farm makes less energy. The turbine itself doesn't change. Prices by size are our estimates.`}
          insight={budgetInsight(rows, mw, cost)}
        >
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <Field label="Prices">
              <Choice<CostBasis> label="Prices" value={costBasis} options={[{ value: "size", label: "By size" }, { value: "same", label: "Same for all" }]} onChange={setCostBasis} />
            </Field>
            <TextButton onClick={resetCosts} disabled={!Object.keys(moved).length}>
              Reset prices
            </TextButton>
          </div>
          <Budget rows={rows} mw={mw} start={start} cost={cost} onCost={setCost} />
        </Panel>
      </div>

      <Step n={3} title="The answer: what does each kWh cost?">
        This comes out the same whether you fix the power or the money, so it settles both.
      </Step>
      <div className="mt-4">
        <Panel
          title="Cost of each kWh"
          hint="Shorter is better. Building the farm, spread over 25 years with 5% interest above inflation, plus yearly upkeep. Uses the prices from step 2."
          insight={kwhInsight(rows, mw, cost)}
        >
          <KwhCost rows={rows} mw={mw} start={start} cost={cost} />
        </Panel>
      </div>
      <ChapterEnd next="summary" title="What moves the cost most?">{sizesEnding(rows, mw, cost)}</ChapterEnd>
    </>
  );
}

const V = 200;

function Plot({ row, side }: { row: Result; side: number }) {
  const { points, turbine, hub } = row;
  return (
    <figure className="min-w-0">
      <svg viewBox={`0 0 ${V} ${V}`} className="block h-auto w-full" role="img" aria-label={`${points.length} turbines on a square of ${(side / 1000).toFixed(1)} km`}>
        <rect x="0.5" y="0.5" width={V - 1} height={V - 1} fill={INK.grid} fillOpacity="0.35" stroke={INK.axis} />
        {points.map(([x, y]) => (
          <g key={`${x} ${y}`}>
            <circle cx={x * V} cy={y * V} r={(turbine.diameter / 2 / side) * V} fill={DELIVERED} fillOpacity="0.35" stroke={DELIVERED} strokeWidth="1" />
            <circle cx={x * V} cy={y * V} r="1.2" fill={INK.strong} />
          </g>
        ))}
      </svg>
      <figcaption className="mt-2 text-xs leading-relaxed text-haze-400">
        <span className="block text-[13px] font-semibold text-haze-100">
          {points.length} × {turbine.name}
        </span>
        {Number((ratedKw(turbine) / 1000).toFixed(2))} MW each, {turbine.diameter.toFixed(0)} m rotor, hub at {hub.toFixed(0)} m, {specificPower(turbine).toFixed(0)} W/m²
      </figcaption>
    </figure>
  );
}

function Energy({ rows, density }: { rows: Result[]; density: number }) {
  const top = Math.max(...rows.map((r) => r.gross));
  const best = Math.max(...rows.map((r) => r.net));
  const x = (v: number) => `${(v / top) * 100}%`;
  return (
    <>
      <ul className="space-y-5">
        {rows.map((r) => (
          <li key={r.id} className="grid grid-cols-1 items-center gap-x-6 gap-y-2 lg:grid-cols-[170px_minmax(0,1fr)_430px]">
            <p className={`text-[13px] ${r.net === best ? "font-semibold text-haze-100" : "text-haze-300"}`}>
              {r.points.length} × {r.turbine.name}
            </p>
            <div className="relative h-6" role="img" aria-label={`${r.net.toFixed(1)} GWh after wakes, ${r.gross.toFixed(1)} before`}>
              <div className="absolute inset-y-0 left-0" style={{ width: x(r.gross), background: LOST }} />
              <div className="absolute inset-y-0 left-0" style={{ width: x(r.net), background: DELIVERED }} />
              <div className="absolute top-1/2 h-0.5 bg-white" style={{ left: x(r.range[0]), width: x(r.range[1] - r.range[0]) }} />
            </div>
            <dl className="grid grid-cols-4 gap-x-3 text-right">
              {[
                ["Gross", `${r.gross.toFixed(1)} GWh`],
                ["Net", `${r.net.toFixed(1)} GWh`],
                ["Wake loss", `${r.loss.toFixed(1)}%`],
                ["Cap. factor", `${r.cf.toFixed(0)}%`],
              ].map(([name, value]) => (
                <div key={name} className="min-w-0">
                  <dt className="text-[11px] text-haze-400">{name}</dt>
                  <dd className={`font-mono text-xs ${name === "Net" ? "text-haze-100" : "text-haze-300"}`}>{value}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <Legend items={[{ id: "net", name: "Net energy", color: DELIVERED }, { id: "lost", name: "Lost to wakes", color: LOST }]} />
        <span className="font-mono text-xs text-haze-400">{density} MW/km² for every farm</span>
      </div>
    </>
  );
}

const PARTS = [
  { id: "tower", name: "Tower height", color: DELIVERED },
  { id: "machine", name: "Rotor and generator", color: INK.text },
  { id: "wakes", name: "Wake losses", color: LOST },
] as const;

function Why({ rows }: { rows: Result[] }) {
  const base = rows.find((r) => r.id === "V80")!;
  const others = rows.filter((r) => r.id !== "V80");
  const values = others.flatMap((r) => PARTS.map((p) => r.why[p.id]));
  const [low, high] = [Math.min(0, ...values), Math.max(0, ...values)];
  const span = high - low || 1;
  const signed = (v: number) => `${v < -0.05 ? "−" : v > 0.05 ? "+" : ""}${Math.abs(v).toFixed(1)}`;
  return (
    <>
      <div className="grid grid-cols-1 gap-x-10 gap-y-5 lg:grid-cols-3">
        {others.map((r) => (
          <div key={r.id}>
            <p className="mb-1.5 flex justify-between gap-3 text-[13px] text-haze-100">
              <span>
                {r.points.length} × {r.turbine.name}
              </span>
              <span className="font-mono text-xs">{signed(r.net - base.net)} GWh</span>
            </p>
            {PARTS.map((p) => {
              const v = r.why[p.id];
              return (
                <div key={p.id} className="flex items-center gap-3">
                  <div className="relative h-4 min-w-0 flex-1">
                    <div className="absolute inset-y-0 w-px" style={{ left: `${(-low / span) * 100}%`, background: INK.muted }} />
                    <div
                      className="absolute inset-y-[3px]"
                      style={{ left: `${((Math.min(0, v) - low) / span) * 100}%`, width: `${(Math.abs(v) / span) * 100}%`, background: p.color }}
                    />
                  </div>
                  <span className="w-11 text-right font-mono text-xs text-haze-300">{signed(v)}</span>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="mt-5">
        <Legend items={PARTS.map((p) => ({ ...p }))} />
      </div>
    </>
  );
}

type Prices = Record<Result["id"], number>;
type Priced = { rows: Result[]; mw: number; start: Prices; cost: Prices };

/** Full width of the bars: room above the starting values, so dragging one price moves one bar. */
const scaleOf = (start: number[], now: number[]) => Math.max(1.25 * Math.max(...start), ...now);

function Bar({ share, best }: { share: number; best: boolean }) {
  return (
    <div className="h-4 min-w-0 flex-1">
      <div className="h-full" style={{ width: `${share * 100}%`, background: best ? DELIVERED : INK.muted }} />
    </div>
  );
}

function Budget({ rows, mw, start, cost, onCost }: Priced & { onCost: (id: Result["id"], v: number) => void }) {
  const energy = rows.map((r) => perBudget(r, mw, cost[r.id]));
  const most = Math.max(...energy);
  const scale = scaleOf(rows.map((r) => perBudget(r, mw, start[r.id])), energy);
  const columns = "lg:grid-cols-[minmax(0,5fr)_minmax(0,3fr)_minmax(0,6fr)] lg:gap-x-10";
  const budget = `$${BUDGET / 1e6} million buys`;
  return (
    <>
      <div aria-hidden className={`mb-3 hidden text-[11px] text-haze-400 lg:grid ${columns}`}>
        <span>Price</span>
        <span>→ {budget}</span>
        <span>→ which makes, each year</span>
      </div>
      <ul className="space-y-7 lg:space-y-5">
        {rows.map((r, i) => {
          const bought = mwFor(cost[r.id]);
          return (
            <li key={r.id} className={`grid grid-cols-1 items-center gap-y-2.5 ${columns}`}>
              <Slider label={r.turbine.name} value={cost[r.id]} display={`$${cost[r.id].toLocaleString("en-US")}/kW`} {...COST} onChange={(v) => onCost(r.id, v)} />
              <p className="flex items-baseline justify-between gap-3 text-xs text-haze-400 lg:block">
                <span className="lg:sr-only">{budget} </span>
                <span>
                  <span className="font-mono text-[13px] text-haze-100">{bought.toFixed(1)} MW</span> ({((bought * 1000) / ratedKw(r.turbine)).toFixed(1)} turbines)
                </span>
              </p>
              <div>
                <p className="mb-1 text-xs text-haze-400 lg:sr-only">which makes, each year</p>
                <div className="flex items-center gap-3">
                  <Bar share={energy[i] / scale} best={energy[i] === most} />
                  <span className="w-28 text-right font-mono text-xs text-haze-100">
                    {energy[i].toFixed(1)} GWh{energy[i] === most && <span className="block text-[11px] text-haze-300">most</span>}
                  </span>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function KwhCost({ rows, mw, start, cost }: Priced) {
  const cents = rows.map((r) => kwhCost(r, mw, cost[r.id]));
  const least = Math.min(...cents);
  const scale = scaleOf(rows.map((r) => kwhCost(r, mw, start[r.id])), cents);
  return (
    <ul className="space-y-5">
      {rows.map((r, i) => (
        <li key={r.id} className="grid grid-cols-1 items-center gap-x-10 gap-y-2 lg:grid-cols-[minmax(0,5fr)_minmax(0,9fr)]">
          <div>
            <p className={`text-[13px] ${cents[i] === least ? "font-semibold text-haze-100" : "text-haze-300"}`}>{r.turbine.name}</p>
            <p className="mt-0.5 text-xs text-haze-400">
              {mw} MW costs ${((mw * cost[r.id]) / 1000).toFixed(1)} million to build and makes {r.net.toFixed(1)} GWh a year
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Bar share={cents[i] / scale} best={cents[i] === least} />
            <span className="w-28 text-right font-mono text-sm text-haze-100">
              {cents[i].toFixed(1)}¢{cents[i] === least && <span className="block text-[11px] text-haze-300">cheapest</span>}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}
