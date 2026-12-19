"use client";

import { useCallback, useDeferredValue, useMemo, useState } from "react";
import { geoEqualEarth } from "d3-geo";
import { useShallow } from "zustand/react/shallow";
import { worldInsight } from "@/lib/atlas/mapInsights";
import { areas, countryMeans, countryValue, latitude, LAYERS, layerValues, longitude, ownerFactors, position, type Country, type View } from "@/lib/atlas/maps";
import { useMapStore } from "@/lib/atlas/store";
import { loadWorld, useNearby, type LoadedWorld } from "@/lib/atlas/useWorld";
import { ChapterIntro, Panel, useWidth } from "../ui";
import { CellCard, coordinates } from "./CellCard";
import { CostPanel, LayerControls } from "./controls";
import { CountryRank } from "./CountryRank";
import { DataTable } from "./DataTable";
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
        where wind farms usually go. Then see what it does to the cost of each kWh.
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
  const pin = pinned === null ? null : projection([longitude(data, pinned), latitude(data, pinned)])!;

  return (
    <>
      <div className="mt-6">
        <LayerControls />
      </div>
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
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <CountryRank countries={countries} layer={layer} view={view} financed={financed && layer === "lcoe"} hovered={country} onHover={setCountry} />
        <div className="grid min-w-0 gap-4">
          <CostPanel />
          <LatitudeMonths grid={data} costs={costs} />
        </div>
      </div>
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
        all. Wind at sea comes in a later chapter.
      </p>
    </>
  );
}
