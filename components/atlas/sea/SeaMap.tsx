"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { geoMercator, geoPath } from "d3-geo";
import type { FeatureCollection } from "geojson";
import { css, glow } from "@/lib/atlas/color";
import type { Costs } from "@/lib/atlas/lcoe";
import { brightness, delivered, LAYERS, position, type MapTurbine } from "@/lib/atlas/maps";
import { DEPTH, latitudeOf, longitudeOf, type Sea, type SeaLayer } from "@/lib/atlas/sea";
import { THAI_RANGE } from "@/lib/atlas/thailand";
import { hoverEnd } from "@/lib/pointer";
import { ScaleKey, useWidth } from "../ui";

const LAND = "#202939";
const THAI = "#34445e";
/** Degrees shown. */
const FRAME = { west: 95.6, east: 103.4, south: 5.6, north: 13.8 };
const NAMES = [
  { name: "Gulf of Thailand", lat: 9.6, lon: 101.2 },
  { name: "Andaman Sea", lat: 7.3, lon: 97.6 },
];

const shade = (layer: SeaLayer, v: number) => {
  if (layer !== "depth") return brightness(layer, position(layer, v, THAI_RANGE[layer]));
  const [lo, hi] = DEPTH.range;
  return 0.12 + 0.86 * (1 - Math.min(1, Math.max(0, Math.log(v / lo) / Math.log(hi / lo))));
};

export function SeaMap({ sea, coast, layer, turbine, costs, best, bestName }: {
  sea: Sea;
  coast: FeatureCollection;
  layer: SeaLayer;
  turbine: MapTurbine;
  costs: Costs;
  best: number;
  bestName: string;
}) {
  const [box, full] = useWidth(600);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const { cells } = sea;

  const width = Math.min(full, 640);
  const { projection, height } = useMemo(() => {
    const unit = geoMercator().scale(1).translate([0, 0]);
    const [x0, y0] = unit([FRAME.west, FRAME.north])!;
    const [x1, y1] = unit([FRAME.east, FRAME.south])!;
    const scale = width / (x1 - x0);
    const height = Math.round((y1 - y0) * scale);
    return { projection: geoMercator().scale(scale).translate([-x0 * scale, -y0 * scale]).clipExtent([[0, 0], [width, height]]), height };
  }, [width]);

  const lookup = useMemo(() => new Map(cells.row.map((r, i) => [r * 1000 + cells.col[i], i])), [cells]);
  const values = useMemo(
    () => (layer === "cf" ? cells.cf[turbine].map((v) => delivered(v, costs)) : layer === "ws" ? cells.ws : cells.depth),
    [cells, layer, turbine, costs],
  );
  const corner = useMemo(() => (row: number, col: number) => projection([sea.west + col * sea.step, sea.south + row * sea.step])!, [projection, sea]);
  const land = useMemo(() => {
    const path = geoPath(projection);
    return coast.features.map((f) => ({ d: path(f) ?? "", thai: f.id === "764" })).filter((f) => f.d);
  }, [coast, projection]);

  // Edges between squares on each side of the depth limit.
  const limit = useMemo(() => {
    let d = "";
    const line = (a: number[], b: number[]) => (d += `M${a[0].toFixed(1)},${a[1].toFixed(1)}L${b[0].toFixed(1)},${b[1].toFixed(1)}`);
    cells.row.forEach((r, i) => {
      const c = cells.col[i];
      const deep = cells.depth[i] > sea.fixed;
      const differs = (key: number) => {
        const j = lookup.get(key);
        return j !== undefined && cells.depth[j] > sea.fixed !== deep;
      };
      if (differs(r * 1000 + c + 1)) line(corner(r, c + 1), corner(r + 1, c + 1));
      if (differs((r + 1) * 1000 + c)) line(corner(r + 1, c), corner(r + 1, c + 1));
    });
    return d;
  }, [cells, sea.fixed, lookup, corner]);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    el.width = Math.round(width * ratio);
    el.height = Math.round(height * ratio);
    ctx.scale(ratio, ratio);
    values.forEach((v, i) => {
      const [x, y] = corner(cells.row[i] + 1, cells.col[i]);
      const [x1, y1] = corner(cells.row[i], cells.col[i] + 1);
      ctx.fillStyle = css(glow(shade(layer, v)));
      // A little larger, so no seams show.
      ctx.fillRect(x, y, x1 - x + 0.6, y1 - y + 0.6);
    });
  }, [values, layer, cells, corner, width, height]);

  function point(e: React.PointerEvent) {
    const r = e.currentTarget.getBoundingClientRect();
    const [lon, lat] = projection.invert!([e.clientX - r.left, e.clientY - r.top])!;
    setHover(lookup.get(Math.floor((lat - sea.south) / sea.step) * 1000 + Math.floor((lon - sea.west) / sea.step)) ?? null);
  }
  const at = (i: number) => projection([longitudeOf(sea, i), latitudeOf(sea, i)])!;
  const star = at(best);
  const spot = hover === null ? null : at(hover);
  const gradient = `linear-gradient(to right, ${Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    return css(glow(layer === "depth" ? 0.12 + 0.86 * (1 - t) : brightness(layer, t)));
  }).join(", ")})`;
  const ends = layer === "depth" ? DEPTH.range.map(DEPTH.format) : THAI_RANGE[layer].map(LAYERS[layer].format);
  const text = { textAnchor: "middle" as const, stroke: "#060d18", strokeWidth: 3, paintOrder: "stroke" as const };

  return (
    <div ref={box} className="min-w-0">
      <div className="mx-auto" style={{ width }}>
        <div
          className="relative touch-pan-y"
          style={{ width, height }}
          role="img"
          aria-label={`Map of ${{ ws: "wind speed", cf: "capacity factor", depth: "water depth" }[layer]} in the seas around Thailand. The windiest shallow water is ${bestName.toLowerCase()}.`}
          onPointerMove={point}
          {...hoverEnd(() => setHover(null))}
          onPointerDown={point}
        >
          <canvas ref={canvas} className="block h-full w-full" />
          <svg width={width} height={height} className="pointer-events-none absolute inset-0">
            <path d={limit} fill="none" stroke="#fff" strokeOpacity={0.75} strokeWidth={1} strokeDasharray="3 2" />
            {land.map((f, i) => (
              <path key={i} d={f.d} fill={f.thai ? THAI : LAND} stroke="#060d18" strokeWidth={0.8} />
            ))}
            {NAMES.map((n) => {
              const [x, y] = projection([n.lon, n.lat])!;
              return (
                <text key={n.name} x={x} y={y} fontSize={12} fill="#fff" fillOpacity={0.85} {...text}>
                  {n.name}
                </text>
              );
            })}
            <circle cx={star[0]} cy={star[1]} r={7} fill="none" stroke="#060d18" strokeWidth={4} />
            <circle cx={star[0]} cy={star[1]} r={7} fill="none" stroke="#fff" strokeWidth={2} />
            <text x={star[0] + 13} y={star[1]} dy="0.34em" fontSize={12} fontWeight={600} fill="#fff" {...text} textAnchor="start">
              {width < 420 ? "Windiest" : "Windiest shallow water"}
            </text>
          </svg>
          {spot && hover !== null && (
            <div
              className="pointer-events-none absolute z-10 w-max max-w-56 border border-night-600 bg-night-950/95 px-3 py-2 text-xs leading-relaxed text-haze-300"
              style={{
                left: spot[0] > width / 2 ? undefined : spot[0] + 14,
                right: spot[0] > width / 2 ? width - spot[0] + 14 : undefined,
                top: Math.min(height - 84, Math.max(0, spot[1] - 30)),
              }}
            >
              <div className="font-mono text-sm text-haze-100">{LAYERS.ws.format(cells.ws[hover])}</div>
              <div>{LAYERS.cf.format(delivered(cells.cf[turbine][hover], costs))} of full power</div>
              <div>
                {DEPTH.format(cells.depth[hover])} deep, {cells.km[hover]} km from shore
              </div>
            </div>
          )}
        </div>
        <div className="mt-3">
          <ScaleKey gradient={gradient} from={ends[0]} to={`${ends[1]} or more`} />
        </div>
      </div>
    </div>
  );
}
