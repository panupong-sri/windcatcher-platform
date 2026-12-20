"use client";

import { useCallback, useDeferredValue, useMemo, useState } from "react";
import { geoEqualEarth } from "d3-geo";
import { useShallow } from "zustand/react/shallow";
import { worldInsight } from "@/lib/atlas/mapInsights";
import { areas, countryMeans, countryValue, latitude, LAYERS, layerValues, longitude, ownerFactors, position, type Country, type View } from "@/lib/atlas/maps";
import { useMapStore } from "@/lib/atlas/store";
import { loadWorld, useNearby, type LoadedWorld } from "@/lib/atlas/useWorld";
import { worldEnding } from "@/lib/atlas/endings";
import { ChapterEnd, ChapterIntro, Panel, Step, useWidth } from "../ui";
import { CellCard, coordinates } from "./CellCard";
import { CostPanel, LayerControls } from "./controls";
import { CountryRank } from "./CountryRank";
import { CountryScatter } from "./CountryScatter";
import { DataTable } from "./DataTable";
import { DayNight } from "./DayNight";
import { HistogramKey } from "./HistogramKey";
import { LatitudeMonths, LatitudeProfile } from "./LatitudeCharts";
import { MapCanvas } from "./MapCanvas";

/** Latitudes at the top and bottom edge. */
const EDGES = [82, -56.5] as const;
const LAND = { typical: "typical land", top: "windiest 10% of land" };

export function WorldChapter() {
  const [ref, loaded, failed] = useNearby(loadWorld);
  return (
    <section ref={ref} aria-labelledby="world" className="mx-auto min-h-[720px] max-w-[1480px] border-t border-night-700 px-4 py-12 sm:px-6">
      <ChapterIntro id="world" title="Where in the world is wind cheap?">
        Wind changes over short distances, so an average hides the good places. Compare typical land with the windiest 10% of each map cell,
        the kind of place wind farms look for. Capacity factor is how much of its full power a turbine averages over a year. LCOE is what each kWh costs
        over the plant&apos;s life. The V80 is an ordinary 2 MW turbine. The low-wind turbine has a much bigger rotor for its power, so it does
        better in weak wind.
      </ChapterIntro>
      {loaded ? (
        <World {...loaded} />
      ) : (
        <p role={failed ? "alert" : undefined} className="py-40 text-center text-sm text-haze-400">
          {failed ? "The map data didn't load. Check your connection and reload the page." : "Loading the world map…"}
        </p>
      )}
    </section>
  );
}

function World({ data, finance, outline }: LoadedWorld) {
  const { layer, land, turbine, financed, ...store } = useMapStore(
    useShallow(({ layer, land, turbine, financed, costs }) => ({ layer, land, turbine, financed, costs })),
  );
  // Redrawing may trail the cost sliders, so they stay smooth.
  const costs = useDeferredValue(store.costs);
  const view: View = useMemo(() => ({ land, turbine, costs }), [land, turbine, costs]);
  const [box, full] = useWidth(1000);
  const [cell, setCell] = useState<number | null>(null);
  const [country, setCountry] = useState<number | null>(null);
  const [pinned, setPinned] = useState<number | null>(null);
  const [pick, setPick] = useState<{ layer: string; part: [number, number] } | null>(null);
  // A filter belongs to the layer it was drawn on.
  const part = pick?.layer === layer ? pick.part : null;

  const wide = full > 760;
  const width = wide ? full - 184 : full;
  const { projection, height } = useMemo(() => {
    const projection = geoEqualEarth().fitWidth(width, { type: "Sphere" });
    const [tx, ty] = projection.translate();
    const top = projection([0, EDGES[0]])![1];
    const height = Math.round(projection([0, EDGES[1]])![1] - top);
    return { projection: projection.translate([tx, ty - top]), height };
  }, [width]);

  const weights = useMemo(() => areas(data), [data]);
  const countries = useMemo(() => countryMeans(data, finance), [data, finance]);
  const factors = useMemo(() => ownerFactors(costs, financed ? countries.map((c) => c.extra) : null, countries.length), [costs, financed, countries]);
  const values = useMemo(() => layerValues(data, layer, view, factors), [data, layer, view, factors]);
  const insight = useMemo(() => worldInsight({ world: data, layer, view, values, weights, countries, financed }), [data, layer, view, values, weights, countries, financed]);

  const { range, format, about, name } = LAYERS[layer];
  const { owner } = data.cells;
  const shown = useMemo(() => {
    if (country !== null) return (i: number) => owner[i] === country;
    if (!part) return null;
    return (i: number) => {
      const t = position(layer, values[i], range);
      return t >= part[0] && (t < part[1] || part[1] === 1);
    };
  }, [country, part, owner, layer, values, range]);

  const yOf = useCallback((lat: number) => projection([0, lat])![1], [projection]);
  const column = (label: string, l: "ws" | "cf" | "lcoe" | "season", v: Partial<View>, extra: (c: Country) => number | undefined = () => 0) => ({
    label,
    value: (c: Country) => countryValue(c, l, { ...view, ...v }, extra(c)),
    show: (c: Country) => LAYERS[l].format(countryValue(c, l, { ...view, ...v }, extra(c))),
  });
  // Pointing at the map also finds the country in the charts.
  const active = cell !== null ? owner[cell] : country;
  const pin = pinned === null ? null : projection([longitude(data, pinned), latitude(data, pinned)])!;

  return (
    <>
      <div className="mt-6">
        <LayerControls />
      </div>
      <Step n={1} title="Where does it blow?">
        Compare places on the map. The curve beside it shows the average at each latitude.
      </Step>
      <div className="mt-4">
        <Panel title={layer === "season" ? name : `${name}, ${LAND[land]}`} hint={`${about} Hover or tap for values and click for details.`} insight={insight}>
          <div ref={box} className="min-w-0">
            <div className="flex gap-4">
              <MapCanvas
                grid={data}
                outline={outline}
                projection={projection}
                width={width}
                height={height}
                values={values}
                layer={layer}
                range={range}
                shown={shown}
                label={`World map of ${name}. The table below lists every country.`}
                hovered={cell}
                onHover={setCell}
                onPick={setPinned}
                tooltip={(i) => (
                  <>
                    <div className="font-semibold text-haze-100">{data.countries[owner[i]].name}</div>
                    <div className="font-mono text-sm text-haze-100">{Number.isNaN(values[i]) ? "No financing data" : format(values[i])}</div>
                    <div className="font-mono text-haze-400">{coordinates(latitude(data, i), longitude(data, i))}</div>
                  </>
                )}
              >
                {pin && (
                  <g transform={`translate(${pin[0]},${pin[1]})`}>
                    <circle r={8} fill="none" stroke="#060d18" strokeWidth={4} />
                    <circle r={8} fill="none" stroke="#fff" strokeWidth={2} />
                  </g>
                )}
              </MapCanvas>
              {wide && <LatitudeProfile grid={data} values={values} layer={layer} range={range} yOf={yOf} height={height} />}
            </div>
          </div>
          <div className="mt-4">
            <HistogramKey layer={layer} values={values} weights={weights} range={range} pick={part} onPick={(p) => setPick(p && { layer, part: p })} />
          </div>
          <p className="mt-1 text-xs text-haze-400">
            Plain grey land is ice, left out because nothing can be built there.{financed && layer === "lcoe" && " Striped countries have no financing estimate."}
          </p>
        </Panel>
      </div>
      {pinned !== null && (
        <div className="mt-4">
          <CellCard world={data} cell={pinned} name={data.countries[owner[pinned]].name} size="110 km high" extra={countries[owner[pinned]].extra} onClose={() => setPinned(null)} />
        </div>
      )}
      <Step n={2} title="Does windy mean cheap?">
        Not always. A country&apos;s loans can cost more than its wind saves.
      </Step>
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <CountryRank countries={countries} layer={layer} view={view} financed={financed && layer === "lcoe"} hovered={active} onHover={setCountry} />
        <CountryScatter countries={countries} view={view} hovered={active} onHover={setCountry} />
      </div>
      <div id="costs" className="mt-4 scroll-mt-[calc(var(--bars,7rem)+1rem)]">
        <CostPanel />
      </div>
      <Step n={3} title="When does it blow?">
        The season depends a lot on latitude, the time of day on the place.
      </Step>
      <div className="mt-4">
        <LatitudeMonths grid={data} costs={costs} />
      </div>
      <DayNight />
      <DataTable
        summary={`Show every country as a table (${LAND[land]})`}
        rows={countries}
        columns={[
          { label: "Country", value: (c) => c.name },
          column("Wind", "ws", {}),
          column("V80", "cf", { turbine: "V80" }),
          column("Low-wind", "cf", { turbine: "LOWWIND" }),
          column("LCOE, V80", "lcoe", { turbine: "V80" }),
          column("LCOE, country financing", "lcoe", { turbine: "V80" }, (c) => c.extra),
          { label: "Financing, extra points", value: (c) => c.extra ?? NaN, show: (c) => `+${c.extra?.toFixed(1)}` },
          column("Seasonality", "season", {}),
        ]}
      />
      <p className="mt-4 max-w-3xl text-xs leading-relaxed text-haze-400">
        This compares regions. It is not a site estimate: it ignores grid, roads, cities, protected land and whether a place can be built on at
        all. It covers land only. The seas around Thailand have their own chapter.
      </p>
      <ChapterEnd next="thailand" title="Where is Thailand windy?">{worldEnding(countries, costs)}</ChapterEnd>
    </>
  );
}
