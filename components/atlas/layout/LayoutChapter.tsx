"use client";

import { useDeferredValue, useMemo } from "react";
import { useAtlasStore } from "@/lib/atlas/store";
import {
  compass, density, extremes, freeEnergy, LAYOUTS, MODELS, prevailing, turnCurve, wakeRose,
  type Farm, type Rose,
} from "@/lib/atlas/layout";
import { modelInsight, pct, rankInsight, roseInsight, spacingInsight, turnInsight, type Range } from "@/lib/atlas/layoutInsights";
import { layoutEnding } from "@/lib/atlas/endings";
import { ChapterEnd, ChapterIntro, Choice, Field, Panel, ScaleKey, Slider, Step } from "../ui";
import { WAKE_GRADIENT } from "@/lib/atlas/color";
import { FarmMap, MAP_MAX } from "./FarmMap";
import { RankChart } from "./RankChart";
import { SpacingChart } from "./SpacingChart";
import { TurnCurve } from "./TurnCurve";
import { WakeRose } from "./WakeRose";

const total = (a: Float64Array) => a.reduce((x, y) => x + y, 0);

export function LayoutChapter({ farm, roses }: { farm: Farm; roses: Rose[] }) {
  const { rose: roseId, layout, spacing, turn, model, from, set, setRose, setTurn } = useAtlasStore();
  const rose = roses.find((r) => r.id === roseId) ?? roses[0];
  const windFrom = from ?? prevailing(rose);

  // Dragging the farm stays smooth; the charts that redraw fully follow a moment later.
  const later = useDeferredValue(turn);

  const free = useMemo(() => freeEnergy(farm, rose), [farm, rose]);
  const freeGwh = useMemo(() => total(free), [free]);
  const even = useMemo(() => freeEnergy(farm, roses.find((r) => r.id === "even")!), [farm, roses]);

  const byModel = useMemo(
    () => MODELS.map((m) => ({ ...m, curve: turnCurve(farm, free, { layout, spacing, model: m.id }) })),
    [farm, free, layout, spacing],
  );
  const curve = byModel.find((m) => m.id === model)!.curve;
  const bySpacing = useMemo(
    () => farm.spacings.map((s) => ({ spacing: s, curve: turnCurve(farm, free, { layout, spacing: s, model }) })),
    [farm, free, layout, model],
  );
  const byLayout = useMemo(() => {
    const curves = (energy: Float64Array) => LAYOUTS.map((l) => ({ ...l, curve: turnCurve(farm, energy, { layout: l.id, spacing, model }) }));
    return { here: curves(free), even: curves(even) };
  }, [farm, free, even, spacing, model]);
  const ranges = (rows: typeof byLayout.here): Range[] =>
    rows.map((l) => {
      const e = extremes(l.curve);
      return { layout: l.id, best: l.curve[e.best], worst: l.curve[e.worst], now: l.curve[later] };
    });
  const here = ranges(byLayout.here);
  const inEven = ranges(byLayout.even);
  const petals = useMemo(
    () => wakeRose(farm, free, rose.sectors.length, { layout, spacing, model }, later),
    [farm, free, rose, layout, spacing, model, later],
  );
  const { best, worst } = extremes(curve);
  const ends = bySpacing.map((s) => {
    const e = extremes(s.curve);
    return { spacing: s.spacing, best: s.curve[e.best], worst: s.curve[e.worst], now: s.curve[later] };
  });

  const loss = curve[turn];
  const gwh = freeGwh * (1 - loss / 100);
  const mw = (farm.count * farm.turbine.ratedKw) / 1000;
  const stats = [
    ["Wake loss", pct(loss), `${pct(curve[best])} at best, ${pct(curve[worst])} at worst`],
    ["Energy a year", `${gwh.toFixed(1)} GWh`, `${(freeGwh - gwh).toFixed(1)} GWh lost to wakes`],
    ["Capacity factor", pct((100 * gwh * 1000) / (mw * 8760)), "after wake loss"],
    ["Land use", `${density(farm, spacing).toFixed(1)} MW/km²`, `${mw} MW on ${(mw / density(farm, spacing)).toFixed(1)} km²`],
  ];

  return (
    <div className="mx-auto max-w-[1480px] border-t border-night-700 px-4 py-12 sm:px-6">
      <ChapterIntro id="layout" title="How much do turbines take from each other?">
        Sixteen {farm.turbine.name} turbines, always the same machines. Each one leaves slower wind behind it, its wake. Turn the
        farm, change its shape or spread it out, and watch what the wakes take.
      </ChapterIntro>

      <div className="mt-6 flex flex-wrap items-end gap-x-6 gap-y-4">
        <Field label="Wind">
          <Choice label="Wind" value={rose.id} onChange={setRose} options={roses.map((r) => ({ value: r.id, label: r.example ? `${r.name} (example)` : r.name }))} />
        </Field>
        <Field label="Layout">
          <Choice label="Layout" value={layout} onChange={(v) => set({ layout: v })} options={LAYOUTS.map((l) => ({ value: l.id, label: l.name }))} />
        </Field>
        <Field label="Wake model">
          <Choice label="Wake model" value={model} onChange={(v) => set({ model: v })} options={MODELS.map((m) => ({ value: m.id, label: m.name }))} />
        </Field>
      </div>

      <Step n={1} title="Which way should the farm face?">
        Turning it costs nothing, because the land and the turbines stay the same.
      </Step>
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Panel
          title="The farm and its wakes"
          hint="Drag the white handle to turn the farm. Choose a petal of the wind rose to blow the wind from there."
          className="xl:row-span-2"
        >
          <FarmMap farm={farm} rose={rose} layout={layout} spacing={spacing} turn={turn} model={model} from={windFrom} onTurn={setTurn} onFrom={(d) => set({ from: d })} />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-haze-400">
            <span>
              Drawn for {farm.wake.ws} m/s from <span className="text-haze-100">{compass(windFrom)}</span>
            </span>
            <ScaleKey gradient={WAKE_GRADIENT} from="full wind" to={`−${MAP_MAX * 100}%`} />
          </div>
          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Slider label="Turn" value={turn} display={`${turn}° clockwise`} min={0} max={179} onChange={setTurn} />
            <Slider
              label="Spacing"
              value={spacing}
              display={`${spacing} rotor diameters`}
              min={farm.spacings[0]}
              max={farm.spacings[farm.spacings.length - 1]}
              onChange={(v) => set({ spacing: v })}
            />
          </div>
          <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 border-t border-night-700 pt-5 xl:grid-cols-4">
            {stats.map(([name, value, note]) => (
              <div key={name}>
                <dt className="text-xs text-haze-400">{name}</dt>
                <dd className="mt-1 text-xl font-semibold text-haze-100">{value}</dd>
                <dd className="mt-0.5 text-xs text-haze-400">{note}</dd>
              </div>
            ))}
          </dl>
        </Panel>
        <Panel
          title="Wake loss at every angle"
          hint="The line is the chosen wake model, the band covers all four. Drag to turn the farm."
          insight={`${turnInsight(curve, freeGwh)} ${modelInsight(byModel.map((m) => m.curve), later)}`}
        >
          <TurnCurve models={byModel} model={model} turn={turn} onTurn={setTurn} />
        </Panel>
        <Panel title="Where the loss comes from" hint="Petal area is energy from that direction in a year. Coral is the part lost to wakes." insight={roseInsight(petals)}>
          <WakeRose petals={petals} />
        </Panel>
      </div>

      <Step n={2} title="What else helps: more space, or another shape?">
        More space always cuts the loss, but it takes land. Shape only matters when the wind has favourite directions.
      </Step>
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Panel
          title="More land, or a better angle"
          hint="Wake loss at each spacing. The band runs from the best to the worst angle."
          insight={spacingInsight(farm.spacings, ends.map((e) => e.now), ends.map((e) => e.best), spacing)}
        >
          <SpacingChart rows={ends} density={(s) => density(farm, s)} spacing={spacing} onSpacing={(s) => set({ spacing: s })} />
        </Panel>
        <Panel
          title="Which shape loses least"
          hint="Each bar runs from a layout's best angle to its worst. Every turbine gets the same land; a single row needs it as one long strip."
          insight={rankInsight(here, inEven)}
        >
          <RankChart title={rose.name} here={here} even={rose.id === "even" ? null : inEven} layout={layout} turn={later} onLayout={(l) => set({ layout: l })} />
        </Panel>
      </div>
      <ChapterEnd next="sizes" title="One big or many small?">{layoutEnding(curve, farm.count)}</ChapterEnd>
    </div>
  );
}
