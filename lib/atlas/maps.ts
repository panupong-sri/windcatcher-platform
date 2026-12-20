import { costFactor, type Costs } from "./lcoe";

/** Land of each cell: the average of all of it, or the windiest 10%. */
export type Land = "typical" | "top";
export type MapTurbine = "V80" | "LOWWIND";

/** Map data written by backend/scripts/world.py. */
export type World = {
  built: string;
  west: number;
  south: number;
  step: number;
  countries: { iso: string; name: string }[];
  cells: {
    /** Index of the cell's country. */
    owner: number[];
    row: number[];
    col: number[];
    /** Mean wind at 100 m, m/s. */
    ws: number[];
    wsTop: number[];
    /** Capacity factor before losses, %. */
    cf: Record<MapTurbine, Record<Land, number[]>>;
    /** 1 where most land is too steep for the wind model to be trusted. */
    rugged: number[];
    /** Energy of each month against the average month, %: 12 arrays. */
    months: number[][];
  };
};
/** What drawing a map needs, for any set of owners. */
export type Grid = Pick<World, "west" | "south" | "step" | "cells">;
export type Finance = { updated: string; extra: Record<string, number> };

export type Layer = "ws" | "cf" | "lcoe" | "season";
export type View = { land: Land; turbine: MapTurbine; costs: Costs };

/** Seasonality is capped here: a calm month can come close to nothing. */
export const SEASON_CAP = 20;
/** Average wind that IEC class III turbines, the low-wind type, are built for. */
export const CLASS_III = 7.5;

type LayerInfo = {
  name: string;
  /** What the map shows, in one sentence. */
  about: string;
  format: (v: number) => string;
  better: "high" | "low";
  /** Fixed colour range, so colours keep their meaning. */
  range: [number, number];
  log?: boolean;
};

export const LAYERS: Record<Layer, LayerInfo> = {
  ws: {
    name: "Wind speed",
    about: "Average wind 100 m above the ground.",
    format: (v) => `${v.toFixed(1)} m/s`,
    better: "high",
    range: [2, 12],
  },
  cf: {
    name: "Capacity factor",
    about: "Share of its full power a turbine averages over the year, after losses.",
    format: (v) => `${v.toFixed(0)}%`,
    better: "high",
    range: [0, 60],
  },
  lcoe: {
    name: "LCOE",
    about: "Lifetime cost of each kWh: building, running and financing, divided by the energy delivered.",
    format: (v) => `${v.toFixed(v < 10 ? 1 : 0)}¢/kWh`,
    better: "low",
    range: [2, 32],
    log: true,
  },
  season: {
    name: "Seasonality",
    about: "Energy in the best month divided by the worst, for a V80 on typical land. 1× means the same all year.",
    format: (v) => (v >= SEASON_CAP ? `over ${SEASON_CAP}×` : `${v.toFixed(1)}×`),
    better: "low",
    range: [1, 16],
    log: true,
  },
};

/** Best month ÷ worst month. */
export function seasonality(months: number[]): number {
  const low = Math.min(...months);
  return low > 0 ? Math.min(SEASON_CAP, Math.max(...months) / low) : SEASON_CAP;
}

/** Capacity factor after losses, %. */
export const delivered = (cf: number, costs: Costs) => cf * (1 - costs.losses / 100);
/** Cents per kWh at a capacity factor after losses. */
export const lcoeAt = (factor: number, net: number) => factor / (net * 87.6);

export const latitude = (world: Grid, cell: number) => world.south + (world.cells.row[cell] + 0.5) * world.step;
export const longitude = (world: Grid, cell: number) => world.west + (world.cells.col[cell] + 0.5) * world.step;

/** Relative land area of each cell: rows shrink towards the poles. */
export const areas = (world: Grid) => world.cells.row.map((_, i) => Math.cos((latitude(world, i) * Math.PI) / 180));

/** costFactor for each owner. NaN where financing has no data. */
export function ownerFactors(costs: Costs, extras: (number | undefined)[] | null, owners: number): number[] {
  if (!extras) return Array<number>(owners).fill(costFactor(costs));
  return extras.map((e) => (e === undefined ? NaN : costFactor(costs, e)));
}

/** One layer's value for every cell. */
export function layerValues({ cells }: Grid, layer: Layer, { land, turbine, costs }: View, factors: number[]): Float32Array {
  const cf = cells.cf[turbine][land];
  return Float32Array.from(cells.owner, (owner, i) => {
    switch (layer) {
      case "ws":
        return (land === "top" ? cells.wsTop : cells.ws)[i];
      case "cf":
        return delivered(cf[i], costs);
      case "lcoe":
        return lcoeAt(factors[owner], delivered(cf[i], costs));
      case "season":
        return seasonality(cells.months.map((m) => m[i]));
    }
  });
}

/** Place of a value in the colour range: 0 to 1 from `range[0]` to `range[1]`. */
export function position(layer: Layer, v: number, [lo, hi]: [number, number]): number {
  const t = LAYERS[layer].log ? Math.log(v / lo) / Math.log(hi / lo) : (v - lo) / (hi - lo);
  return Math.min(1, Math.max(0, t));
}

export function valueAt(layer: Layer, t: number, [lo, hi]: [number, number]): number {
  return LAYERS[layer].log ? lo * Math.pow(hi / lo, t) : lo + (hi - lo) * t;
}

/** Brightness 0 to 1. The bright end is always the better one for wind power,
 * and the darkest land still stands out from the sea. */
export function brightness(layer: Layer, t: number): number {
  return 0.12 + 0.86 * (LAYERS[layer].better === "low" ? 1 - t : t);
}

/** Share of land area in each of `bins` equal steps of the colour range. */
export function histogram(values: ArrayLike<number>, weights: number[], layer: Layer, range: [number, number], bins: number): number[] {
  const out = Array<number>(bins).fill(0);
  let total = 0;
  for (let i = 0; i < values.length; i++) {
    if (Number.isNaN(values[i])) continue;
    out[Math.min(bins - 1, Math.floor(position(layer, values[i], range) * bins))] += weights[i];
    total += weights[i];
  }
  return total ? out.map((v) => v / total) : out;
}

/** Mean of a layer in each grid row, NaN for rows without land. */
export function rowMeans(world: Grid, values: ArrayLike<number>): number[] {
  const sum: number[] = [];
  const count: number[] = [];
  world.cells.row.forEach((r, i) => {
    if (!Number.isFinite(values[i])) return;
    sum[r] = (sum[r] ?? 0) + values[i];
    count[r] = (count[r] ?? 0) + 1;
  });
  return Array.from({ length: Math.max(...world.cells.row) + 1 }, (_, r) => (count[r] ? sum[r] / count[r] : NaN));
}

/** Capacity factor of a V80 on typical land for each month, then each grid
 * row, after losses. */
export function rowMonths(world: Grid, costs: Costs): number[][] {
  const cf = world.cells.cf.V80.typical;
  return world.cells.months.map((month) => rowMeans(world, month.map((share, i) => (delivered(cf[i], costs) * share) / 100)));
}

export type Country = {
  index: number;
  iso: string;
  name: string;
  cells: number;
  /** Relative land area, for sizing marks. */
  area: number;
  ws: Record<Land, number>;
  /** Before losses, %. */
  cf: Record<MapTurbine, Record<Land, number>>;
  season: number;
  /** Points added to the discount rate, if known. */
  extra: number | undefined;
};

/** Area-weighted average of each country. */
export function countryMeans(world: World, finance: Finance): Country[] {
  const { cells, countries } = world;
  const weights = areas(world);
  const inside = countries.map((): number[] => []);
  cells.owner.forEach((o, i) => inside[o].push(i));
  return countries.map(({ iso, name }, index) => {
    const list = inside[index];
    const area = list.reduce((s, i) => s + weights[i], 0);
    const mean = (v: number[]) => list.reduce((s, i) => s + v[i] * weights[i], 0) / area;
    const both = (c: Record<Land, number[]>) => ({ typical: mean(c.typical), top: mean(c.top) });
    return {
      index,
      iso,
      name,
      cells: list.length,
      area,
      ws: { typical: mean(cells.ws), top: mean(cells.wsTop) },
      cf: { V80: both(cells.cf.V80), LOWWIND: both(cells.cf.LOWWIND) },
      season: seasonality(cells.months.map((m) => mean(m.map((v, i) => v * cells.cf.V80.typical[i])))),
      extra: finance.extra[iso],
    };
  });
}

/** A country's value in a layer. `extra` is its financing, in points. */
export function countryValue(c: Country, layer: Layer, { land, turbine, costs }: View, extra: number | undefined): number {
  switch (layer) {
    case "ws":
      return c.ws[land];
    case "cf":
      return delivered(c.cf[turbine][land], costs);
    case "lcoe":
      return extra === undefined ? NaN : lcoeAt(costFactor(costs, extra), delivered(c.cf[turbine][land], costs));
    case "season":
      return c.season;
  }
}

/** Countries big enough to average fairly on a 1° map. */
export const LARGE = 5;
