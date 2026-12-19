"use client";

import { hoverEnd } from "@/lib/pointer";
import { useEffect, useMemo, useRef } from "react";
import { geoGraticule10, geoPath, type GeoProjection } from "d3-geo";
import { glow } from "@/lib/atlas/color";
import { brightness, latitude, longitude, position, type Layer, type World } from "@/lib/atlas/maps";
import type { Outline } from "@/lib/atlas/useWorld";

const EMPTY = [38, 52, 74];
const HATCH = [84, 100, 124];
/** Cells this far away may colour land on the coast that has none of its own. */
const REACH = 1;

type Raster = { W: number; H: number; cell: Int32Array; alpha: Uint8Array };

/** Finds the map cell under every pixel once, so recolouring is only a lookup.
 * Works for projections where a row of pixels is one latitude. */
function rasterize(grid: World, projection: GeoProjection, outline: Outline, width: number, height: number, ratio: number): Raster {
  const W = Math.round(width * ratio);
  const H = Math.round(height * ratio);
  const mask = document.createElement("canvas");
  mask.width = W;
  mask.height = H;
  const ctx = mask.getContext("2d", { willReadFrequently: true })!;
  ctx.scale(ratio, ratio);
  ctx.beginPath();
  geoPath(projection, ctx)(outline.land);
  ctx.fill();
  const pixels = ctx.getImageData(0, 0, W, H).data;

  const { row, col } = grid.cells;
  const rows = Math.max(...row) + 1;
  const cols = Math.max(...col) + 1;
  const lookup = new Int32Array(rows * cols).fill(-1);
  row.forEach((r, i) => (lookup[r * cols + col[i]] = i));

  const cell = new Int32Array(W * H).fill(-1);
  const alpha = new Uint8Array(W * H);
  const middle = projection([longitudeOf(projection), 0])![0];
  for (let py = 0; py < H; py++) {
    const y = (py + 0.5) / ratio;
    const a = projection.invert!([middle, y]);
    const b = projection.invert!([middle + 1, y]);
    if (!a || !b) continue;
    const perPixel = b[0] - a[0];
    const gr = (a[1] - grid.south) / grid.step - 0.5;
    for (let px = 0; px < W; px++) {
      const at = py * W + px;
      alpha[at] = pixels[at * 4 + 3];
      if (!alpha[at]) continue;
      const gc = (a[0] + ((px + 0.5) / ratio - middle) * perPixel - grid.west) / grid.step - 0.5;
      const r = Math.round(gr);
      const c = Math.round(gc);
      let found = r >= 0 && r < rows && c >= 0 && c < cols ? lookup[r * cols + c] : -1;
      if (found < 0) {
        let best = Infinity;
        for (let dr = -REACH; dr <= REACH; dr++) {
          for (let dc = -REACH; dc <= REACH; dc++) {
            const [nr, nc] = [r + dr, c + dc];
            if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
            const i = lookup[nr * cols + nc];
            const d = (nr - gr) ** 2 + (nc - gc) ** 2;
            if (i >= 0 && d < best) [best, found] = [d, i];
          }
        }
      }
      cell[at] = found;
    }
  }
  return { W, H, cell, alpha };
}

/** Longitude at the centre of the map, where inverting is always safe. */
const longitudeOf = (projection: GeoProjection) => projection.center()[0];

export function MapCanvas({
  grid,
  outline,
  projection,
  width,
  height,
  values,
  layer,
  range,
  shown,
  label,
  hovered,
  onHover,
  onPick,
  tooltip,
  children,
}: {
  grid: World;
  outline: Outline;
  projection: GeoProjection;
  width: number;
  height: number;
  values: Float32Array;
  layer: Layer;
  range: [number, number];
  /** Cells to keep bright. Others fade. Null shows all. */
  shown: ((cell: number) => boolean) | null;
  label: string;
  hovered: number | null;
  onHover: (cell: number | null) => void;
  onPick: (cell: number) => void;
  tooltip: (cell: number) => React.ReactNode;
  children?: React.ReactNode;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const raster = useRef<{ key: unknown[]; value: Raster } | null>(null);
  const path = useMemo(() => geoPath(projection), [projection]);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const key = [grid, outline, projection, width, height, ratio];
    if (!raster.current || raster.current.key.some((k, i) => k !== key[i])) {
      raster.current = { key, value: rasterize(grid, projection, outline, width, height, ratio) };
    }
    const { W, H, cell, alpha } = raster.current.value;
    if (el.width !== W || el.height !== H) {
      el.width = W;
      el.height = H;
    }
    const colours = new Uint8Array(values.length * 4);
    for (let i = 0; i < values.length; i++) {
      const known = Number.isFinite(values[i]);
      const c = known ? glow(brightness(layer, position(layer, values[i], range))) : EMPTY;
      const fade = !shown || shown(i) ? 1 : 0.16;
      for (let k = 0; k < 3; k++) colours[i * 4 + k] = EMPTY[k] * 0.7 * (1 - fade) + c[k] * fade;
      colours[i * 4 + 3] = known ? 1 : 0;
    }
    const image = ctx.createImageData(W, H);
    const out = image.data;
    const pitch = Math.round(5 * ratio);
    for (let at = 0; at < cell.length; at++) {
      if (!alpha[at]) continue;
      const i = cell[at] * 4;
      const o = at * 4;
      const striped = i >= 0 && !colours[i + 3] && ((at % W) + Math.floor(at / W)) % pitch < ratio;
      for (let k = 0; k < 3; k++) out[o + k] = striped ? HATCH[k] : i < 0 ? EMPTY[k] : colours[i + k];
      out[o + 3] = alpha[at];
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.putImageData(image, 0, 0);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const draw = geoPath(projection, ctx);
    ctx.globalCompositeOperation = "destination-over";
    ctx.beginPath();
    draw(geoGraticule10());
    ctx.strokeStyle = "#14233c";
    ctx.lineWidth = 0.7;
    ctx.stroke();
    ctx.globalCompositeOperation = "source-over";
    ctx.beginPath();
    draw(outline.borders);
    ctx.strokeStyle = "rgba(6,13,24,0.6)";
    ctx.lineWidth = 0.6;
    ctx.stroke();
  }, [grid, outline, projection, width, height, values, layer, range, shown]);

  function under(e: React.PointerEvent | React.MouseEvent): number | null {
    const r = canvas.current?.getBoundingClientRect();
    if (!r || !raster.current) return null;
    const { W, H, cell, alpha } = raster.current.value;
    const px = Math.floor(((e.clientX - r.left) / r.width) * W);
    const py = Math.floor(((e.clientY - r.top) / r.height) * H);
    if (px < 0 || py < 0 || px >= W || py >= H) return null;
    const at = py * W + px;
    return alpha[at] && cell[at] >= 0 ? cell[at] : null;
  }

  function point(e: React.PointerEvent) {
    const cell = under(e);
    if (cell !== hovered) onHover(cell);
  }

  const spot = hovered === null ? null : projection([longitude(grid, hovered), latitude(grid, hovered)]);

  return (
    <div
      className="relative cursor-crosshair"
      style={{ width, height }}
      role="img"
      aria-label={label}
      onPointerMove={point}
      {...hoverEnd(() => onHover(null))}
      onPointerDown={point}
      onClick={(e) => {
        const cell = under(e);
        if (cell !== null) onPick(cell);
      }}
    >
      <canvas ref={canvas} className="block h-full w-full" />
      <svg width={width} height={height} className="pointer-events-none absolute inset-0 overflow-visible">
        {children}
        {hovered !== null && <path d={path(cellShape(grid, hovered)) ?? ""} fill="none" stroke="#fff" strokeWidth={1.5} />}
      </svg>
      {spot && hovered !== null && (
        <div
          className="pointer-events-none absolute z-10 w-max max-w-56 border border-night-600 bg-night-950/95 px-3 py-2 text-xs leading-relaxed text-haze-300"
          style={{
            left: spot[0] > width / 2 ? undefined : spot[0] + 14,
            right: spot[0] > width / 2 ? width - spot[0] + 14 : undefined,
            top: Math.min(height - 70, Math.max(0, spot[1] - 24)),
          }}
        >
          {tooltip(hovered)}
        </div>
      )}
    </div>
  );
}

function cellShape(grid: World, cell: number): GeoJSON.LineString {
  const [x, y, h] = [longitude(grid, cell), latitude(grid, cell), grid.step / 2];
  return { type: "LineString", coordinates: [[x - h, y - h], [x + h, y - h], [x + h, y + h], [x - h, y + h], [x - h, y - h]] };
}
