/** Thailand in detail: 5 km cells, provinces and four regions at 250 m.
 * Data written by backend/scripts/thailand.py. */
import type { Costs } from "./lcoe";
import { delivered, lcoeAt, seasonality, type Country, type Grid, type Land, type Layer, type MapTurbine } from "./maps";

type Means = { ws: number; wsTop: number; cf: Record<MapTurbine, Record<Land, number>> };
/** km² of land with at least 6 and 7 m/s. */
type Windy = { "6": number; "7": number };

export type Province = Means & {
  name: string;
  thai: string;
  region: string;
  km2: number;
  /** Area in the official border file, km². */
  official: number;
  windy: Windy;
  /** Median height of the windiest 10%, m. */
  height: number;
  months: number[];
};
export type Region = { id: string; name: string; south: number; west: number; slice: number };
export type ZoomInfo = { span: number; size: number; speedStep: number; cfStep: number; regions: Region[] };

export type ThailandFile = Omit<Grid, "cells"> & {
  built: string;
  country: Means & { km2: number; windy: Windy };
  provinces: Province[];
  cells: Omit<Grid["cells"], "months">;
  /** Cells per side of a block that shares its months. */
  block: number;
  months: Record<string, number[]>;
  zoom: ZoomInfo;
};
export type Thailand = Omit<ThailandFile, "cells"> & Grid;

export type Farm = {
  name: string;
  lat: number;
  lon: number;
  turbines: number;
  /** Mapped wind at 100 m. */
  ws: number;
  /** Modelled capacity factor before losses, %, where turbine sizes are known. */
  cf: number | null;
  known: number;
  real?: { years: [string, number][]; wind?: number };
};
export type Farms = { nation: { gwh: number; mw: number; year: number; knownMw: number; cf: number }; farms: Farm[]; turbines: [number, number][] };

/** Colour ranges for Thailand, the same on both maps so colours keep their meaning. */
export const THAI_RANGE: Record<Layer, [number, number]> = { ws: [2, 8], cf: [0, 40], lcoe: [3, 48], season: [1, 16] };

export function withMonths(file: ThailandFile): Thailand {
  const { row, col } = file.cells;
  const own = row.map((r, i) => file.months[`${Math.floor(r / file.block)},${Math.floor(col[i] / file.block)}`]);
  return { ...file, cells: { ...file.cells, months: Array.from({ length: 12 }, (_, m) => own.map((v) => v[m])) } };
}

/** Provinces in the form the country charts use. */
export function provinceMeans(provinces: Province[], extra: number): Country[] {
  return provinces.map((p, index) => ({
    index, iso: p.name, name: p.name, cells: Infinity, area: p.km2, extra, cf: p.cf, season: seasonality(p.months),
    ws: { typical: p.ws, top: p.wsTop },
  }));
}

// --- Zoom regions ---------------------------------------------------------

/** One region, row by row from the north-west corner. */
export type Zoom = {
  region: Region;
  size: number;
  span: number;
  /** Wind at 100 m in steps, rounded down. Read it with speedAt. */
  speed: Uint8Array;
  cf: Record<MapTurbine, Uint8Array>;
  /** Metres. 0 is the sea. */
  height: Uint16Array;
  /** 1 + province, or 0 outside Thailand. */
  province: Uint8Array;
  steep: Uint8Array;
  speedStep: number;
  cfStep: number;
};

/** Undoes the packing of thailand.py: 7 layers as steps along each row. */
export function unpackZoom(bytes: Uint8Array, region: Region, { size, span, speedStep, cfStep }: ZoomInfo): Zoom {
  const n = size * size;
  if (bytes.length !== 7 * n) throw new Error("Unexpected size of the region file");
  const data = new Uint8Array(bytes);
  for (let at = 0; at < data.length; at += size) for (let c = 1; c < size; c++) data[at + c] += data[at + c - 1];
  const layer = (i: number) => data.subarray(i * n, (i + 1) * n);
  const [high, low] = [layer(3), layer(4)];
  return {
    region, size, span, speedStep, cfStep,
    speed: layer(0), cf: { V80: layer(1), LOWWIND: layer(2) },
    height: Uint16Array.from(high, (h, i) => h * 256 + low[i]),
    province: layer(5), steep: layer(6),
  };
}

export async function loadZoom(region: Region, info: ZoomInfo): Promise<Zoom> {
  const r = await fetch(`/atlas/zoom/${region.id}.bin`);
  if (!r.ok || !r.body) throw new Error(`Region file ${r.status}`);
  const plain = new Response(r.body.pipeThrough(new DecompressionStream("gzip")));
  return unpackZoom(new Uint8Array(await plain.arrayBuffer()), region, info);
}

/** Wind of one stored step, m/s: its middle. */
export const speedAt = (b: number, step: number) => (b + 0.5) * step;

export type ZoomLayer = Exclude<Layer, "season">;

/** A layer's value for each of the 256 stored steps, so drawing is a lookup. */
export function zoomSteps(zoom: Zoom, layer: ZoomLayer, costs: Costs, factor: number): Float32Array {
  return Float32Array.from({ length: 256 }, (_, b) => {
    if (layer === "ws") return speedAt(b, zoom.speedStep);
    const net = delivered(b * zoom.cfStep, costs);
    return layer === "cf" ? net : lcoeAt(factor, net);
  });
}

export const zoomLayer = (zoom: Zoom, layer: ZoomLayer, turbine: MapTurbine) => (layer === "ws" ? zoom.speed : zoom.cf[turbine]);

export const zoomLat = (z: Zoom, row: number) => z.region.south + z.span * (1 - (row + 0.5) / z.size);
export const zoomLon = (z: Zoom, col: number) => z.region.west + (z.span * (col + 0.5)) / z.size;
export const zoomRow = (z: Zoom, lat: number) => Math.min(z.size - 1, Math.max(0, Math.floor(((z.region.south + z.span - lat) / z.span) * z.size)));

/** km² of one point, by row. */
const pointArea = (z: Zoom, row: number) => 110.57 * 111.32 * (z.span / z.size) ** 2 * Math.cos((zoomLat(z, row) * Math.PI) / 180);

/** Land with at least `limit` m/s: its area, how much of it is steep, and all Thai land here. */
export function windyLand(z: Zoom, limit: number): { km2: number; steep: number; land: number } {
  let [km2, steep, land] = [0, 0, 0];
  for (let r = 0, i = 0; r < z.size; r++) {
    const area = pointArea(z, r);
    for (let c = 0; c < z.size; c++, i++) {
      if (!z.province[i]) continue;
      land += area;
      if (z.speed[i] * z.speedStep < limit - 1e-6) continue;
      km2 += area;
      if (z.steep[i]) steep += area;
    }
  }
  return { km2, steep, land };
}

export type SlicePoint = { height: number; speed: number | null };
/** Height and wind from west to east along one row. Wind is null outside Thailand. */
export function slice(z: Zoom, row: number): SlicePoint[] {
  const at = row * z.size;
  return Array.from({ length: z.size }, (_, c) => ({ height: z.height[at + c], speed: z.province[at + c] ? speedAt(z.speed[at + c], z.speedStep) : null }));
}

/** Light from the north-west, about 1 on flat ground. */
export function hillshade(z: Zoom): Float32Array {
  const { size, height } = z;
  const out = new Float32Array(size * size);
  const metres = (z.span / size) * 110570;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const h = (rr: number, cc: number) => height[Math.min(size - 1, Math.max(0, rr)) * size + Math.min(size - 1, Math.max(0, cc))];
      const east = (h(r, c + 1) - h(r, c - 1)) / (2 * metres);
      const south = (h(r + 1, c) - h(r - 1, c)) / (2 * metres);
      out[r * size + c] = Math.min(1.35, Math.max(0.5, 1 + 1.6 * (east + south)));
    }
  }
  return out;
}
