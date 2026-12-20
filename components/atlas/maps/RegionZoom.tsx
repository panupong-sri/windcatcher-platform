"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { geoPath, geoTransform } from "d3-geo";
import { css, glow } from "@/lib/atlas/color";
import type { Costs } from "@/lib/atlas/lcoe";
import { brightness, delivered, LAYERS, lcoeAt, position } from "@/lib/atlas/maps";
import { useLabStore, useMapStore } from "@/lib/atlas/store";
import {
  hillshade, loadZoom, slice, speedAt, THAI_RANGE, windyLand, zoomLat, zoomLayer, zoomLon, zoomRow, zoomSteps,
  type Farms, type Region, type Thailand, type Zoom, type ZoomLayer,
} from "@/lib/atlas/thailand";
import { regionInsight, sliceInsight } from "@/lib/atlas/thailandInsights";
import type { Outline } from "@/lib/atlas/useWorld";
import { hoverEnd } from "@/lib/pointer";
import { Panel, ScaleKey, Slider, TextButton, useWidth } from "../ui";
import { SPEED } from "../wind/WindChapter";
import { SliceChart } from "./SliceChart";

const SEA = [11, 22, 38];
const ABROAD = [32, 41, 57];
const CALM = [44, 56, 76];

type Props = { region: Region; data: Thailand; farms: Farms; outline: Outline; factor: number; costs: Costs; caution: string };

export function RegionZoom(props: Props) {
  const { region, data } = props;
  const [zoom, setZoom] = useState<Zoom | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    loadZoom(region, data.zoom).then(
      (z) => live && setZoom(z),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [region, data]);
  if (zoom) return <Loaded {...props} zoom={zoom} />;
  return (
    <Panel title={region.name}>
      <p role={failed ? "alert" : undefined} className="py-60 text-center text-sm text-haze-400">
        {failed ? "This region didn't load. Check your connection, or update your browser if it is older than 2023." : "Loading the region…"}
      </p>
    </Panel>
  );
}

function Loaded({ region, data, farms, outline, factor, costs, caution, zoom }: Props & { zoom: Zoom }) {
  const { turbine, ...store } = useMapStore();
  const setWind = useLabStore((s) => s.setWind);
  // Months come from a much coarser grid, so there is nothing to zoom into.
  const layer: ZoomLayer = store.layer === "season" ? "ws" : store.layer;
  const { size, province } = zoom;
  const [limit, setLimit] = useState(0);
  const [row, setRow] = useState(() => zoomRow(zoom, region.slice));
  const [hover, setHover] = useState<number | null>(null);
  const [pinned, setPinned] = useState<number | null>(null);
  const [box, full] = useWidth(700);
  const canvas = useRef<HTMLCanvasElement>(null);

  const middle = region.south + zoom.span / 2;
  const width = Math.min(full, 760);
  const height = Math.round(width / Math.cos((middle * Math.PI) / 180));
  const range = THAI_RANGE[layer];
  const { name, format } = LAYERS[layer];

  const shade = useMemo(() => hillshade(zoom), [zoom]);
  const steps = useMemo(() => zoomSteps(zoom, layer, costs, factor), [zoom, layer, costs, factor]);
  const bytes = zoomLayer(zoom, layer, turbine);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const colours = Array.from(steps, (v) => glow(brightness(layer, Number.isFinite(v) ? position(layer, v, range) : 1)));
    const image = ctx.createImageData(size, size);
    const out = image.data;
    const least = limit / zoom.speedStep - 1e-6;
    for (let i = 0; i < size * size; i++) {
      const sea = !province[i] && !zoom.height[i];
      const c = !province[i] ? (sea ? SEA : ABROAD) : zoom.speed[i] < least ? CALM : colours[bytes[i]];
      // Pale colours would hide the hills, so light is softened there.
      const light = sea ? 1 : 1 + (shade[i] - 1) * 0.8;
      for (let k = 0; k < 3; k++) out[i * 4 + k] = c[k] * light;
      out[i * 4 + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
  }, [zoom, size, province, steps, bytes, layer, range, limit, shade]);

  const [px, py] = [(lon: number) => ((lon - region.west) / zoom.span) * width, (lat: number) => ((region.south + zoom.span - lat) / zoom.span) * height];
  const borders = useMemo(() => {
    const to = geoTransform({
      point(lon, lat) {
        this.stream.point(((lon - region.west) / zoom.span) * width, ((region.south + zoom.span - lat) / zoom.span) * height);
      },
    });
    return geoPath(to)(outline.borders) ?? "";
  }, [outline, region, zoom, width, height]);

  const land = useMemo(() => windyLand(zoom, limit || 6), [zoom, limit]);
  const points = useMemo(() => slice(zoom, row), [zoom, row]);
  const within = ([lat, lon]: [number, number]) => lat > region.south && lat < region.south + zoom.span && lon > region.west && lon < region.west + zoom.span;

  function under(e: React.PointerEvent | React.MouseEvent): number {
    const r = e.currentTarget.getBoundingClientRect();
    const at = (v: number) => Math.min(size - 1, Math.max(0, Math.floor(v * size)));
    return at((e.clientY - r.top) / r.height) * size + at((e.clientX - r.left) / r.width);
  }
  const details = (i: number) => {
    const speed = speedAt(zoom.speed[i], zoom.speedStep);
    const net = (t: "V80" | "LOWWIND") => delivered(zoom.cf[t][i] * zoom.cfStep, costs);
    return { speed, net, cost: lcoeAt(factor, net(turbine)), height: zoom.height[i], owner: province[i] ? data.provinces[province[i] - 1] : null };
  };
  const spot = hover === null ? null : { x: ((hover % size) + 0.5) * (width / size), y: (Math.floor(hover / size) + 0.5) * (height / size), ...details(hover) };
  const pin = pinned === null ? null : { x: ((pinned % size) + 0.5) * (width / size), y: (Math.floor(pinned / size) + 0.5) * (height / size), ...details(pinned) };
  const lineY = (row + 0.5) * (height / size);
  const gradient = `linear-gradient(to right, ${Array.from({ length: 9 }, (_, i) => css(glow(brightness(layer, i / 8)))).join(", ")})`;

  return (
    <Panel
      title={`${region.name}: ${name === "LCOE" ? name : name.toLowerCase()} in detail`}
      hint={`Points about 275 m apart, with hills shaded. ${store.layer === "season" ? "Months are only known on a coarse grid, so this shows wind speed. " : ""}Click anywhere to keep its values and move the slice there.`}
      insight={regionInsight(region.name, land, limit || 6, data.country)}
    >
      <div ref={box} className="min-w-0">
        <div className="mx-auto" style={{ width }}>
          <div
            className="relative cursor-crosshair overflow-hidden"
            style={{ width, height }}
            role="img"
            aria-label={`Map of ${name} in ${region.name}`}
            onPointerMove={(e) => setHover(under(e))}
            {...hoverEnd(() => setHover(null))}
            onPointerDown={(e) => setHover(under(e))}
            onClick={(e) => {
              const i = under(e);
              setRow(Math.floor(i / size));
              setPinned(province[i] ? i : null);
            }}
          >
            <canvas ref={canvas} width={size} height={size} className="block h-full w-full" />
            <svg width={width} height={height} className="pointer-events-none absolute inset-0">
              <path d={borders} fill="none" stroke="#060d18" strokeOpacity={0.65} strokeWidth={1} />
              {farms.turbines.filter(within).map(([lat, lon], i) => (
                <circle key={i} cx={px(lon)} cy={py(lat)} r={1.9} fill="#fff" stroke="#060d18" strokeWidth={0.8} />
              ))}
              <line x1={0} x2={width} y1={lineY} y2={lineY} stroke="#060d18" strokeWidth={3} strokeOpacity={0.6} />
              <line x1={0} x2={width} y1={lineY} y2={lineY} stroke="#fff" strokeWidth={1.2} strokeDasharray="6 4" />
              {farms.farms.filter((f) => within([f.lat, f.lon])).map((f) => {
                const end = px(f.lon) > width * 0.6;
                return (
                  <text key={f.name} x={px(f.lon) + (end ? -14 : 14)} y={py(f.lat)} dy="0.32em" textAnchor={end ? "end" : "start"} fontSize={12} fontWeight={600} fill="#fff" stroke="#060d18" strokeWidth={3.5} paintOrder="stroke">
                    {f.name}
                  </text>
                );
              })}
              {pin && (
                <>
                  <circle cx={pin.x} cy={pin.y} r={8} fill="none" stroke="#060d18" strokeWidth={4} />
                  <circle cx={pin.x} cy={pin.y} r={8} fill="none" stroke="#fff" strokeWidth={2} />
                </>
              )}
            </svg>
            {spot && (
              <div
                className="pointer-events-none absolute z-10 w-max max-w-52 border border-night-600 bg-night-950/95 px-3 py-2 text-xs leading-relaxed text-haze-300"
                style={{
                  left: spot.x > width / 2 ? undefined : spot.x + 14,
                  right: spot.x > width / 2 ? width - spot.x + 14 : undefined,
                  top: Math.min(height - 84, Math.max(0, spot.y - 30)),
                }}
              >
                <div className="font-semibold text-haze-100">{spot.owner?.name ?? (spot.height ? "Outside Thailand" : "Water")}</div>
                {spot.owner && <div className="font-mono text-sm text-haze-100">{format(steps[bytes[hover!]])}</div>}
                {spot.height > 0 && <div className="font-mono">{spot.height} m high</div>}
              </div>
            )}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <ScaleKey gradient={gradient} from={format(range[0])} to={`${format(range[1])} or more`} />
            <span className="text-xs text-haze-400">White dots are wind turbines</span>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
            <Slider label="Show only land with at least" value={limit} display={limit ? `${limit.toFixed(1)} m/s` : "all land"} min={0} max={9} step={0.5} onChange={setLimit} />
            <Slider label="Slice at latitude" value={size - 1 - row} display={`${zoomLat(zoom, row).toFixed(2)}°N`} min={0} max={size - 1} onChange={(v) => setRow(size - 1 - v)} />
          </div>
          <SliceChart points={points} width={width} insight={sliceInsight(points)} column={hover !== null && Math.floor(hover / size) === row ? hover % size : null} onHover={(c) => setHover(c === null ? null : row * size + c)} />
          {pin?.owner && (
            <div className="mt-4 border border-wind-500/60 p-3 text-xs text-haze-300">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="font-semibold text-haze-100">
                  {pin.owner.name} <span className="font-normal">{pin.owner.thai}</span>
                  <span className="ml-2 font-mono font-normal text-haze-400">
                    {zoomLat(zoom, Math.floor(pinned! / size)).toFixed(3)}°N {zoomLon(zoom, pinned! % size).toFixed(3)}°E
                  </span>
                </p>
                <TextButton
                  onClick={() => {
                    setWind({ mean: Math.min(SPEED.max, Math.max(SPEED.min, Math.round(pin.speed * 10) / 10)) });
                    document.getElementById("wind-lab")?.scrollIntoView({ behavior: "smooth" });
                  }}
                >
                  Try {pin.speed.toFixed(1)} m/s in the Wind lab
                </TextButton>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-5">
                {[
                  ["Wind at 100 m", LAYERS.ws.format(pin.speed)],
                  ["V80", LAYERS.cf.format(pin.net("V80"))],
                  ["Low-wind", LAYERS.cf.format(pin.net("LOWWIND"))],
                  [`LCOE, ${turbine === "V80" ? "V80" : "low-wind"}`, LAYERS.lcoe.format(pin.cost)],
                  ["Height", `${pin.height} m`],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-haze-400">{label}</dt>
                    <dd className="mt-0.5 font-mono text-sm text-haze-100">{value}</dd>
                  </div>
                ))}
              </dl>
              {zoom.steep[pinned!] > 0 && <p className="mt-2">Rugged hills: building is hard and the wind model is less reliable here.</p>}
            </div>
          )}
          {caution && <p className="mt-4 border-l-2 border-haze-400 pl-3 text-xs leading-relaxed text-haze-300">{caution}</p>}
        </div>
      </div>
    </Panel>
  );
}
