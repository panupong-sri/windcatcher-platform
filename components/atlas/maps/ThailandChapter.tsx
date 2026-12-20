"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { geoMercator } from "d3-geo";
import { useShallow } from "zustand/react/shallow";
import { costFactor } from "@/lib/atlas/lcoe";
import { areas, countryValue, latitude, LAYERS, layerValues, longitude, ownerFactors, position, type Country, type View } from "@/lib/atlas/maps";
import { useMapStore } from "@/lib/atlas/store";
import { provinceMeans, THAI_RANGE, type Region } from "@/lib/atlas/thailand";
import { costCaution, thailandInsight } from "@/lib/atlas/thailandInsights";
import { loadThailand, useNearby, type LoadedThailand } from "@/lib/atlas/useWorld";
import { thailandEnding } from "@/lib/atlas/endings";
import { ChapterEnd, ChapterIntro, Panel, Step, useWidth } from "../ui";
import { CellCard } from "./CellCard";
import { LayerControls } from "./controls";
import { DataTable } from "./DataTable";
import { HistogramKey } from "./HistogramKey";
import { MapCanvas } from "./MapCanvas";
import { ProvinceRank } from "./ProvinceRank";
import { RealityChart } from "./RealityChart";
import { RegionPicker } from "./RegionPicker";
import { RegionZoom } from "./RegionZoom";

const LAND = { typical: "typical land", top: "windiest 10% of land" };

export function ThailandChapter() {
  const [ref, loaded, failed] = useNearby(loadThailand);
  return (
    <section ref={ref} aria-labelledby="thailand" className="mx-auto min-h-[900px] max-w-[1480px] border-t border-night-700 px-4 py-12 sm:px-6">
      <ChapterIntro id="thailand" title="Where is Thailand windy?">
        Most of Thailand is calm, so the average says little. Good wind gathers on a few ridges, hills and gaps. Find them on the map, then zoom
        in to see how the wind follows the land.
      </ChapterIntro>
      {loaded ? (
        <Thailand {...loaded} />
      ) : (
        <p role={failed ? "alert" : undefined} className="py-40 text-center text-sm text-haze-400">
          {failed ? "The Thailand map didn't load. Check your connection and reload the page." : "Loading the Thailand map…"}
        </p>
      )}
    </section>
  );
}

function Thailand({ data, extra, farms, outline }: LoadedThailand) {
  const { layer, land, turbine, financed, ...store } = useMapStore(
    useShallow(({ layer, land, turbine, financed, costs }) => ({ layer, land, turbine, financed, costs })),
  );
  // Redrawing may trail the cost sliders, so they stay smooth.
  const costs = useDeferredValue(store.costs);
  const view: View = useMemo(() => ({ land, turbine, costs }), [land, turbine, costs]);
  const { provinces, cells, zoom } = data;
  const { owner } = cells;
  const [box, full] = useWidth(420);
  const [cell, setCell] = useState<number | null>(null);
  const [province, setProvince] = useState<number | null>(null);
  const [pinned, setPinned] = useState<number | null>(null);
  const [region, setRegion] = useState<Region>(zoom.regions[0]);
  const [pick, setPick] = useState<{ layer: string; part: [number, number] } | null>(null);
  // A filter belongs to the layer it was drawn on.
  const part = pick?.layer === layer ? pick.part : null;

  const width = Math.min(full, 420);
  const height = Math.round(width * 1.8);
  const projection = useMemo(() => geoMercator().fitExtent([[4, 4], [width - 4, height - 4]], outline.land), [width, height, outline]);

  const points = financed ? extra : 0;
  const weights = useMemo(() => areas(data), [data]);
  const means = useMemo(() => provinceMeans(provinces, extra), [provinces, extra]);
  const values = useMemo(
    () => layerValues(data, layer, view, ownerFactors(costs, financed ? provinces.map(() => extra) : null, provinces.length)),
    [data, layer, view, costs, financed, provinces, extra],
  );
  const range = THAI_RANGE[layer];
  const shown = useMemo(() => {
    if (province !== null) return (i: number) => owner[i] === province;
    if (!part) return null;
    return (i: number) => {
      const t = position(layer, values[i], range);
      return t >= part[0] && (t < part[1] || part[1] === 1);
    };
  }, [province, part, owner, layer, values, range]);

  const { name, format, about } = LAYERS[layer];
  const caution = layer === "lcoe" ? costCaution(farms, costs) : "";
  const inside = (lat: number, lon: number) =>
    zoom.regions.find((r) => lat > r.south && lat < r.south + zoom.span && lon > r.west && lon < r.west + zoom.span);
  const choose = (i: number) => {
    setPinned(i);
    const found = inside(latitude(data, i), longitude(data, i));
    if (found) setRegion(found);
  };
  const frame = ({ south, west }: Region) => {
    const [x, y] = projection([west, south + zoom.span])!;
    const [x2, y2] = projection([west + zoom.span, south])!;
    return { x, y, width: x2 - x, height: y2 - y };
  };
  const pin = pinned === null ? null : projection([longitude(data, pinned), latitude(data, pinned)])!;
  const column = (label: string, l: "ws" | "cf" | "lcoe" | "season", v: Partial<View> = {}) => ({
    label,
    value: (c: Country) => countryValue(c, l, { ...view, ...v }, points),
    show: (c: Country) => LAYERS[l].format(countryValue(c, l, { ...view, ...v }, points)),
  });

  return (
    <>
      <div className="mt-6">
        <LayerControls />
      </div>
      {layer === "lcoe" && (
        <p className="mt-3 text-xs text-haze-400">
          Build cost, financing and losses come from the{" "}
          <a href="#costs" className="text-haze-100 underline underline-offset-2">
            cost panel in the World chapter
          </a>
          .
        </p>
      )}
      <Step n={1} title="Where is it windy, and why there?">
        Pick a region on the map or in the list, then move the slice to see how the wind follows the hills.
      </Step>
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
        <div className="grid min-w-0 grid-cols-1 gap-4 md:max-xl:grid-cols-[minmax(0,1fr)_280px] xl:flex xl:flex-col">
        <Panel
          title={layer === "season" ? name : `${name}, ${LAND[land]}`}
          hint={`${about} Each cell is about 5 km. White frames are the zoom regions: click inside one to open it. White dots are wind farms.`}
          insight={thailandInsight(data, layer, view, points)}
        >
          <div ref={box} className="min-w-0">
            <div className="mx-auto" style={{ width }}>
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
                label={`Thailand map of ${name}. The table below lists every province.`}
                hovered={cell}
                onHover={setCell}
                onPick={choose}
                tooltip={(i) => (
                  <>
                    <div className="font-semibold text-haze-100">
                      {provinces[owner[i]].name} <span className="font-normal">{provinces[owner[i]].thai}</span>
                    </div>
                    <div className="font-mono text-sm text-haze-100">{format(values[i])}</div>
                  </>
                )}
              >
                {zoom.regions.map((r) => {
                  const f = frame(r);
                  const on = r.id === region.id;
                  return (
                    <g key={r.id}>
                      <rect {...f} fill="none" stroke="#060d18" strokeWidth={on ? 4 : 3} />
                      <rect {...f} fill="none" stroke="#fff" strokeWidth={on ? 2 : 1} strokeDasharray={on ? undefined : "4 3"} />
                      <text x={f.x + f.width / 2} y={f.y - 6} textAnchor="middle" fontSize={11} fontWeight={on ? 600 : 400} fill="#fff" stroke="#060d18" strokeWidth={3} paintOrder="stroke">
                        {r.name}
                      </text>
                    </g>
                  );
                })}
                {farms.farms.map((f) => {
                  const [x, y] = projection([f.lon, f.lat])!;
                  return <circle key={f.name} cx={x} cy={y} r={3} fill="#fff" stroke="#060d18" strokeWidth={1.5} />;
                })}
                {pin && <circle cx={pin[0]} cy={pin[1]} r={7} fill="none" stroke="#fff" strokeWidth={2} />}
              </MapCanvas>
            </div>
          </div>
          <div className="mt-4">
            <HistogramKey layer={layer} values={values} weights={weights} range={range} pick={part} onPick={(p) => setPick(p && { layer, part: p })} />
          </div>
          {caution && <p className="mt-2 border-l-2 border-haze-400 pl-3 text-xs leading-relaxed text-haze-300">{caution}</p>}
        </Panel>
          <RegionPicker data={data} farms={farms} region={region} onRegion={setRegion} />
        </div>
        <RegionZoom key={region.id} region={region} data={data} farms={farms} outline={outline} factor={costFactor(costs, points)} costs={costs} caution={caution} />
      </div>
      {pinned !== null && (
        <div className="mt-4">
          <CellCard world={data} cell={pinned} name={`${provinces[owner[pinned]].name} ${provinces[owner[pinned]].thai}`} size="5 km wide" extra={extra} onClose={() => setPinned(null)} />
        </div>
      )}
      <Step n={2} title="Which provinces have it, and can you trust the map?">
        The wind comes from a model, so we checked it against farms that already run.
      </Step>
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <ProvinceRank provinces={provinces} means={means} layer={layer} view={view} extra={points} hovered={cell !== null ? owner[cell] : province} onHover={setProvince} />
        <RealityChart farms={farms} costs={costs} />
      </div>
      <DataTable
        summary={`Show every province as a table (${LAND[land]})`}
        rows={means}
        columns={[
          { label: "Province", value: (c) => c.name, show: (c) => `${c.name} ${provinces[c.index].thai}` },
          { label: "Region", value: (c) => provinces[c.index].region },
          column("Wind", "ws"),
          { label: "Land from 6 m/s", value: (c) => provinces[c.index].windy["6"], show: (c) => `${Math.round(provinces[c.index].windy["6"])} km²` },
          column("V80", "cf", { turbine: "V80" }),
          column("Low-wind", "cf", { turbine: "LOWWIND" }),
          column(financed ? "LCOE, country financing" : "LCOE", "lcoe"),
          column("Seasonality", "season"),
        ]}
      />
      <p className="mt-4 max-w-3xl text-xs leading-relaxed text-haze-400">
        Windy does not mean buildable. National parks, forest, military areas, homes, roads and the grid are not on these maps, and much of the
        windy land in Tak and Prachuap is mountain. The windiest 10% means the windiest tenth of each 5 km cell here and of each 110 km cell on the world map,
        so the two maps can differ.
      </p>
      <ChapterEnd next="wind-lab" title="What can one turbine make?">{thailandEnding(data, farms)}</ChapterEnd>
    </>
  );
}
