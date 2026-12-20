"use client";

import { useMemo } from "react";
import type { Rose } from "@/lib/atlas/layout";
import { pct } from "@/lib/atlas/layoutInsights";
import { useLabStore } from "@/lib/atlas/store";
import { atHeight, capacityFactor, energyMwh, HIGHEST_HUB, lowestHub, ratedKw, specificPower, year, type TurbineFile, type Wind } from "@/lib/atlas/wind";
import { heightInsight, hoursInsight, rotorInsight, speedInsight } from "@/lib/atlas/windInsights";
import { labEnding } from "@/lib/atlas/endings";
import { ChapterEnd, ChapterIntro, Choice, Field, Panel, Slider, Step } from "../ui";
import { EnergyStack } from "./EnergyStack";
import { HeightChart } from "./HeightChart";
import { SpeedChart } from "./SpeedChart";
import { WindCalendar } from "./WindCalendar";

export const SPEED = { min: 3, max: 12 };

const steadiness = (k: number) => (k < 1.8 ? "gusty" : k < 2.6 ? "typical" : "steady");

/** Slider values for a site, rounded to their steps. */
const siteWind = (r: Rose): Wind => ({
  mean: Math.round(r.at100!.mean * 10) / 10,
  k: Math.round(r.at100!.k * 10) / 10,
  shear: Math.round(r.at100!.shear * 100) / 100,
});

export function WindChapter({ file, roses }: { file: TurbineFile; roses: Rose[] }) {
  const { ws, turbines } = file;
  const { wind, turbine: id, hub, setWind, setTurbine, setHub, setSite } = useLabStore();
  const turbine = turbines.find((t) => t.id === id) ?? turbines[0];
  const places = roses.filter((r) => r.at100).map((r) => ({ id: r.id, name: r.name, wind: siteWind(r) }));
  // Sliders can land on a site's values too, so match on the wind itself.
  const place = places.find((p) => p.wind.mean === wind.mean && p.wind.k === wind.k && p.wind.shear === wind.shear)?.id ?? "";

  const mean = atHeight(wind, hub);
  const slices = useMemo(() => year(ws, turbine, mean, wind.k), [ws, turbine, mean, wind.k]);
  const windier = useMemo(() => year(ws, turbine, mean + 1, wind.k), [ws, turbine, mean, wind.k]);
  const mwh = energyMwh(slices);
  const cf = capacityFactor(ws, turbine, mean, wind.k);
  const low = Math.max(80, lowestHub(turbine));

  const stats = [
    ["Wind at the hub", `${mean.toFixed(1)} m/s`, `${wind.mean.toFixed(1)} m/s at 100 m`],
    ["Capacity factor", pct(cf), "before any losses"],
    ["Energy a year", mwh >= 9950 ? `${(mwh / 1000).toFixed(0)} GWh` : `${(mwh / 1000).toFixed(1)} GWh`, "one turbine"],
    ["Rotor loading", `${specificPower(turbine).toFixed(0)} W/m²`, `${Number((ratedKw(turbine) / 1000).toFixed(2))} MW, ${turbine.diameter.toFixed(0)} m rotor`],
  ];

  return (
    <div className="mx-auto max-w-[1480px] border-t border-night-700 px-4 py-12 sm:px-6">
      <ChapterIntro id="wind-lab" title="What can one turbine make?">
        This is the Wind lab: one turbine, one year. It starts with the wind on the map at Huai Bong, Thailand&apos;s biggest group of wind farms. Change the wind or the machine and see why a little more wind can make much more energy.
      </ChapterIntro>

      <div className="mt-6 flex flex-wrap items-end gap-x-6 gap-y-4">
        <Field label="Start from a place">
          <Choice label="Place" value={place} onChange={(v) => setSite(v, places.find((p) => p.id === v)!.wind)} options={places.map((p) => ({ value: p.id, label: p.name }))} />
        </Field>
        <Field label="Turbine">
          <Choice label="Turbine" value={turbine.id} onChange={(v) => setTurbine(turbines.find((t) => t.id === v)!)} options={turbines.map((t) => ({ value: t.id, label: t.name }))} />
        </Field>
      </div>
      <div className="mt-5 grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
        <Slider label="Average wind at 100 m" value={wind.mean} display={`${wind.mean.toFixed(1)} m/s`} min={SPEED.min} max={SPEED.max} step={0.1} onChange={(v) => setWind({ mean: v })} />
        <Slider label="Hub height" value={hub} display={`${hub} m`} min={lowestHub(turbine)} max={HIGHEST_HUB} step={5} onChange={setHub} />
        <Slider label="Steadiness (Weibull k)" value={wind.k} display={`${wind.k.toFixed(1)}, ${steadiness(wind.k)}`} min={1.4} max={3.4} step={0.1} onChange={(v) => setWind({ k: v })} />
        <Slider label="Growth with height (shear)" value={wind.shear} display={wind.shear.toFixed(2)} min={0.05} max={0.35} step={0.01} onChange={(v) => setWind({ shear: v })} />
      </div>
      <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 border-t border-night-700 pt-5 lg:grid-cols-4 lg:gap-x-8">
        {stats.map(([name, value, note]) => (
          <div key={name}>
            <dt className="text-xs text-haze-400">{name}</dt>
            <dd className="mt-1 text-xl font-semibold text-haze-100">{value}</dd>
            <dd className="mt-0.5 text-xs text-haze-400">{note}</dd>
          </div>
        ))}
      </dl>

      <Step n={1} title="Why does a little more wind matter so much?">
        Energy rises much faster than wind speed. A bigger rotor or a taller tower helps too.
      </Step>
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Panel
          title="Hours × power = energy"
          hint="How often each wind speed blows, what the turbine makes at that speed, and the energy that results."
          insight={hoursInsight(slices)}
          className="xl:row-span-2"
        >
          <EnergyStack slices={slices} windier={windier} mean={mean} />
        </Panel>
        <Panel
          title="A little more wind"
          hint="Capacity factor against average wind at the hub, for the chosen turbine and the other three. Drag to change the wind."
          insight={`${speedInsight(ws, turbine, mean, wind.k)} ${rotorInsight(ws, turbines, mean, wind.k)}`}
        >
          <SpeedChart
            ws={ws}
            turbines={turbines}
            turbine={turbine}
            k={wind.k}
            mean={mean}
            onMean={(m) => setWind({ mean: Math.round(Math.min(SPEED.max, Math.max(SPEED.min, m / Math.pow(hub / 100, wind.shear))) * 10) / 10 })}
          />
        </Panel>
        <Panel
          title="A taller tower"
          hint="Arrows show average wind at each height, bars the capacity factor with the hub there. The turbine is drawn to scale."
          insight={heightInsight(ws, turbine, wind, low, low + 40)}
        >
          <HeightChart ws={ws} turbine={turbine} wind={wind} hub={hub} onHub={setHub} />
        </Panel>
      </div>
      <Step n={2} title="When does the energy come?">
        The same year, spread over months, hours and days.
      </Step>
      <WindCalendar ws={ws} turbine={turbine} />
      <ChapterEnd next="layout" title="How much do turbines take from each other?">{labEnding(cf, mwh / 1000)}</ChapterEnd>
    </div>
  );
}
