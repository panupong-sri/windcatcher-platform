/** Wind and water depth in the seas around Thailand.
 * Data written by backend/scripts/sea.py. */
import { costFactor, type Costs } from "./lcoe";
import { areas, delivered, latitude, LAYERS, lcoeAt, longitude, type MapTurbine } from "./maps";
import type { Thailand } from "./thailand";

/** The V80s that stand at Horns Rev: hub in m, capacity factor in % as reported and as modelled before losses. */
type RealFarm = { hub: number; cf: number; years: [number, number]; model: number };
type Place = { ws: number; cf: Record<MapTurbine, number>; depth?: number; real?: RealFarm };
export type SeaFile = {
  west: number; south: number; step: number;
  /** Farthest from shore, km; deepest for fixed foundations, m; closest a farm may stand, km. */
  reach: number; fixed: number; near: number;
  steps: { ws: number; cf: number };
  /** One byte per cell, depth two. */
  cells: { row: string; col: string; ws: string; km: string; deep: string; depth: string; cf: Record<MapTurbine, string> };
  places: Record<"huaibong" | "hornsrev", Place>;
};
export type Sea = Omit<SeaFile, "cells" | "steps"> & {
  cells: { row: number[]; col: number[]; ws: number[]; depth: number[]; km: number[]; cf: Record<MapTurbine, number[]> };
  /** km² of each cell. */
  km2: number[];
};

export function unpackSea({ cells, steps, ...file }: SeaFile): Sea {
  const bytes = (text: string, step = 1) => Array.from(atob(text), (c) => c.charCodeAt(0) * step);
  const low = bytes(cells.depth);
  const grid = {
    row: bytes(cells.row), col: bytes(cells.col), ws: bytes(cells.ws, steps.ws), km: bytes(cells.km),
    depth: bytes(cells.deep).map((h, i) => h * 256 + low[i]), cf: { V80: bytes(cells.cf.V80, steps.cf), LOWWIND: bytes(cells.cf.LOWWIND, steps.cf) },
  };
  const size = 110.57 * 111.32 * file.step ** 2;
  return { ...file, cells: grid, km2: grid.row.map((r) => size * Math.cos(((file.south + (r + 0.5) * file.step) * Math.PI) / 180)) };
}

/** IRENA's 2024 world averages for wind at sea: build cost $/kW, running cost $/kW a year, capacity factor %, ¢/kWh. */
export const SEA_2024 = { capex: 2852, om: 102, cf: 42, lcoe: 7.9 };
export const SEA_CAPEX = { min: 1002, max: 4502, step: 50 };

export type SeaLayer = "ws" | "cf" | "depth";
/** Colour range of the depth map, m, on a log scale. */
export const DEPTH = { range: [5, 1000] as const, format: (v: number) => `${v < 100 ? Math.round(v) : (Math.round(v / 10) * 10).toLocaleString("en-US")} m` };

/** Cells where today's fixed foundations can stand, away from the beach. */
export const shallow = ({ cells, fixed, near }: Sea) => cells.depth.flatMap((d, i) => (d <= fixed && cells.km[i] >= near ? [i] : []));

/** The windiest of those cells. */
export const bestShallow = (sea: Sea) => shallow(sea).reduce((a, b) => (sea.cells.ws[b] > sea.cells.ws[a] || (sea.cells.ws[b] === sea.cells.ws[a] && sea.cells.cf.V80[b] > sea.cells.cf.V80[a]) ? b : a));

/** Province of the land closest to a cell. */
export function nearestProvince(sea: Sea, cell: number, land: Thailand): string {
  const [lat, lon] = [latitudeOf(sea, cell), longitudeOf(sea, cell)];
  let best = 0;
  let least = Infinity;
  land.cells.owner.forEach((_, i) => {
    const d = (latitude(land, i) - lat) ** 2 + ((longitude(land, i) - lon) * Math.cos((lat * Math.PI) / 180)) ** 2;
    if (d < least) [least, best] = [d, i];
  });
  return land.provinces[land.cells.owner[best]].name;
}
export const latitudeOf = (sea: Sea, i: number) => sea.south + (sea.cells.row[i] + 0.5) * sea.step;
export const longitudeOf = (sea: Sea, i: number) => sea.west + (sea.cells.col[i] + 0.5) * sea.step;

export type Spot = { id: "ridge" | "gulf" | "north"; name: string; where: string; ws: number; cf: number; capex: number; om: number; cents: number };

/** A Thai ridge, the best shallow water and the North Sea. Capacity factor is after losses. */
export function spots(sea: Sea, province: string, turbine: MapTurbine, costs: Costs, seaCapex: number): Spot[] {
  const price = (cf: number, capex: number, om: number) => lcoeAt(costFactor({ ...costs, capex, om }), cf);
  const i = bestShallow(sea);
  const { huaibong, hornsrev } = sea.places;
  const row = (id: Spot["id"], name: string, where: string, ws: number, gross: number, capex: number, om: number): Spot => {
    const cf = delivered(gross, costs);
    return { id, name, where, ws, cf, capex, om, cents: price(cf, capex, om) };
  };
  return [
    row("ridge", "Huai Bong", "On land, where wind farms run today", huaibong.ws, huaibong.cf[turbine], costs.capex, costs.om),
    row("gulf", `Off ${province}`, `${DEPTH.format(sea.cells.depth[i])} deep, ${sea.cells.km[i]} km from shore`, sea.cells.ws[i], sea.cells.cf[turbine][i], seaCapex, SEA_2024.om),
    row("north", "Horns Rev, North Sea", `${DEPTH.format(hornsrev.depth!)} deep, off Denmark`, hornsrev.ws, hornsrev.cf[turbine], seaCapex, SEA_2024.om),
  ];
}

/** Build cost at sea that would match the ridge, $/kW. Negative when running costs alone are too much. */
export function matchingCapex([ridge, gulf]: Spot[], costs: Costs): number {
  const perDollar = (costFactor({ ...costs, capex: 1, om: 0 }));
  return (ridge.cents * gulf.cf * 87.6 - gulf.om * 100) / perDollar;
}

export type Bin = { from: number; fixed: number; deep: number };
export const BIN = 0.5;
/** Sea area by wind speed, km², split at the depth limit. */
export function windBins(sea: Sea): Bin[] {
  const { ws, depth } = sea.cells;
  const at = (v: number) => Math.floor(v / BIN + 1e-6);
  const all = ws.map(at);
  const first = all.reduce((a, b) => Math.min(a, b));
  const last = all.reduce((a, b) => Math.max(a, b));
  const bins = Array.from({ length: last - first + 1 }, (_, i) => ({ from: (first + i) * BIN, fixed: 0, deep: 0 }));
  all.forEach((b, i) => (bins[b - first][depth[i] <= sea.fixed ? "fixed" : "deep"] += sea.km2[i]));
  return bins;
}

const speed = LAYERS.ws.format;
const km2 = (v: number) => `${(Math.round(v / 100) * 100).toLocaleString("en-US")} km²`;
const cents = (v: number) => `${v.toFixed(1)}¢`;

export function seaInsight(sea: Sea, land: Thailand, province: string): string {
  const best = bestShallow(sea);
  const mean = (v: ArrayLike<number>, w: number[]) => w.reduce((s, x, i) => s + x * v[i], 0) / w.reduce((a, b) => a + b, 0);
  return `Thailand's sea averages ${speed(mean(sea.cells.ws, sea.km2))}, against ${speed(mean(land.cells.ws, areas(land)))} on its land. But it has no ridges that speed the wind up. The windiest water shallow enough for fixed foundations is off ${province}, at ${speed(sea.cells.ws[best])}.`;
}

export function depthInsight(sea: Sea): string {
  const total = sea.km2.reduce((a, b) => a + b, 0);
  const area = (test: (i: number) => boolean) => sea.km2.reduce((s, v, i) => (test(i) ? s + v : s), 0);
  const reachable = area((i) => sea.cells.depth[i] <= sea.fixed);
  const windy = area((i) => sea.cells.depth[i] <= sea.fixed && sea.cells.ws[i] >= 5.5);
  return `${Math.round((100 * reachable) / total)}% of this sea is up to ${sea.fixed} m deep. Only ${km2(windy)} of that averages 5.5 m/s or more. Space isn't the problem. Wind is.`;
}

export function spotsInsight(list: Spot[], costs: Costs): string {
  const [ridge, gulf, north] = list;
  const match = matchingCapex(list, costs);
  const times = (v: number) => `${v.toFixed(1)} times`;
  const verdict =
    gulf.cents > ridge.cents
      ? `A kWh from the best Thai water would cost ${times(gulf.cents / ridge.cents)} as much as one from the ridge: ${cents(gulf.cents)} against ${cents(ridge.cents)}. ${match > 0 ? `To match it, building at sea would have to cost about $${(Math.round(match / 10) * 10).toLocaleString("en-US")} per kW.` : "Upkeep at sea alone costs more than that, so even a free farm couldn't match it."}`
      : `At this price the best Thai water beats the ridge: ${cents(gulf.cents)} against ${cents(ridge.cents)} per kWh.`;
  return `${verdict} At Horns Rev the same turbine makes ${times(north.cf / gulf.cf)} the energy, at ${cents(north.cents)} per kWh.`;
}

/** The model against the farm that stands at Horns Rev. */
export function hornsRevCheck(sea: Sea, costs: Costs): string {
  const { hub, cf, years, model } = sea.places.hornsrev.real!;
  const net = delivered(model, costs);
  const gap = net - cf;
  const verdict = Math.abs(gap) < 1 ? "about the same" : gap > 0 ? "so the model is optimistic at sea too" : "so the model is pessimistic there";
  return `A real farm of V80s has stood at Horns Rev since ${years[0]}, on ${hub} m towers. It averaged ${cf.toFixed(0)}% of full power up to ${years[1]}. With that tower the model gives ${net.toFixed(0)}%, ${verdict}.`;
}

export const seaEnding = ([ridge, gulf]: Spot[], turbines: number) =>
  gulf.cents > ridge.cents
    ? `With today's prices the best Thai wind power is on land. So back to Huai Bong, where ${turbines} turbines stand in an average wind of ${speed(ridge.ws)}.`
    : `At the price you chose, the sea would win. Most of Thailand's turbines still stand on land, so back to Huai Bong: ${turbines} of them, in an average wind of ${speed(ridge.ws)}.`;
