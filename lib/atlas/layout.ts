/** Wake losses for any wind rose and any turn of the farm.
 *
 * Wake loss depends only on where the wind comes from relative to the farm, so
 * PyWake ran once per layout, spacing, model, relative direction and speed
 * (backend/scripts/build_atlas.py). Here that table meets a wind rose. */

export type Layout = "square" | "staggered" | "stretched" | "row";
export type Model = "NOJ" | "Bastankhah" | "GCL" | "IEA37Gaussian";
export type Sector = { dirDeg: number; freqPct: number; weibullA: number; weibullK: number };
export type Rose = {
  id: string;
  name: string;
  /** Made up to show a pattern, not measured or modelled for a place. */
  example?: boolean;
  years?: [number, number];
  height?: number;
  meanWs?: number;
  /** Mean at 100 m in the weather model, where the rose was moved to the map's wind. */
  model?: number;
  /** Mean speed, Weibull k and shear exponent at 100 m. */
  at100?: { mean: number; k: number; shear: number };
  sectors: Sector[];
};

export const LAYOUTS: { id: Layout; name: string }[] = [
  { id: "square", name: "Square" },
  { id: "staggered", name: "Staggered" },
  { id: "stretched", name: "Stretched" },
  { id: "row", name: "Single row" },
];
export const MODELS: { id: Model; name: string }[] = [
  { id: "NOJ", name: "Jensen" },
  { id: "Bastankhah", name: "Bastankhah" },
  { id: "GCL", name: "Larsen" },
  { id: "IEA37Gaussian", name: "IEA37" },
];

export type LayoutFile = {
  turbine: { name: string; ratedKw: number; diameter: number; hubHeight: number; powerKw: number[] };
  count: number;
  ti: number;
  ws: number[];
  directions: number;
  spacings: number[];
  points: Record<Layout, [number, number][]>;
  loss: Record<Model, Record<Layout, string>>;
  wake: { ws: number; behind: [number, number]; beside: [number, number]; deficit: Record<Model, string> };
};

export type Farm = Omit<LayoutFile, "loss" | "wake"> & {
  /** Share lost, in 1/255, by [spacing][direction][speed]. */
  loss: Record<Model, Record<Layout, Uint8Array>>;
  wake: Omit<LayoutFile["wake"], "deficit"> & { deficit: Record<Model, Uint8Array> };
};

function bytes(text: string): Uint8Array {
  const raw = atob(text);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

const mapValues = <K extends string, A, B>(o: Record<K, A>, f: (a: A) => B) =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v as A)])) as Record<K, B>;

export function decode(file: LayoutFile): Farm {
  return {
    ...file,
    loss: mapValues(file.loss, (byLayout) => mapValues(byLayout, bytes)),
    wake: { ...file.wake, deficit: mapValues(file.wake.deficit, bytes) },
  };
}

const HOURS = 8760;
const below = (u: number, s: Sector) => 1 - Math.exp(-Math.pow(u / s.weibullA, s.weibullK));

/** Sector a direction belongs to, as PyWake assigns it. */
const sectorOf = (dir: number, n: number) => Math.round((dir * n) / 360) % n;

/** Energy without wakes, GWh a year for the whole farm, by [1° direction][speed]. */
export function freeEnergy(farm: Farm, rose: Rose): Float64Array {
  const n = rose.sectors.length;
  const speeds = farm.ws.length;
  const half = (farm.ws[1] - farm.ws[0]) / 2;
  const total = rose.sectors.reduce((sum, s) => sum + s.freqPct, 0);
  const bySector = rose.sectors.map((s) => {
    const perDegree = (s.freqPct / total / (360 / n)) * HOURS * farm.count * 1e-6;
    return farm.ws.map((u, i) => perDegree * (below(u + half, s) - below(u - half, s)) * farm.turbine.powerKw[i]);
  });
  const out = new Float64Array(360 * speeds);
  for (let d = 0; d < 360; d++) out.set(bySector[sectorOf(d, n)], d * speeds);
  return out;
}

export type Case = { layout: Layout; spacing: number; model: Model };

function table(farm: Farm, { layout, spacing, model }: Case): Uint8Array {
  const size = farm.directions * farm.ws.length;
  const i = farm.spacings.indexOf(spacing);
  return farm.loss[model][layout].subarray(i * size, (i + 1) * size);
}

/** Wake loss, %, for every whole degree the farm can be turned (0 to 179,
 * clockwise). */
export function turnCurve(farm: Farm, free: Float64Array, which: Case): number[] {
  const speeds = farm.ws.length;
  const half = farm.directions;
  const lost = table(farm, which);
  // Opposite winds lose the same share, so fold the rose in half.
  const folded = new Float64Array(half * speeds);
  let total = 0;
  for (let i = 0; i < free.length; i++) {
    folded[i % folded.length] += free[i];
    total += free[i];
  }
  return Array.from({ length: half }, (_, turn) => {
    let sum = 0;
    for (let d = 0; d < half; d++) {
      const from = d * speeds;
      const at = ((d - turn + half) % half) * speeds;
      for (let u = 0; u < speeds; u++) sum += folded[from + u] * lost[at + u];
    }
    return ((sum / 255) * 100) / total;
  });
}

export type Petal = { dirDeg: number; free: number; lost: number };

/** Energy without wakes and energy lost to them, GWh a year, per rose sector. */
export function wakeRose(farm: Farm, free: Float64Array, sectors: number, which: Case, turn: number): Petal[] {
  const speeds = farm.ws.length;
  const half = farm.directions;
  const lost = table(farm, which);
  const out = Array.from({ length: sectors }, (_, i) => ({ dirDeg: (i * 360) / sectors, free: 0, lost: 0 }));
  for (let d = 0; d < 360; d++) {
    const petal = out[sectorOf(d, sectors)];
    const at = ((d - turn + 360) % half) * speeds;
    for (let u = 0; u < speeds; u++) {
      const e = free[d * speeds + u];
      petal.free += e;
      petal.lost += (e * lost[at + u]) / 255;
    }
  }
  return out;
}

export function extremes(curve: number[]): { best: number; worst: number } {
  let best = 0;
  let worst = 0;
  curve.forEach((v, i) => {
    // Symmetric layouts repeat; a hair's difference is rounding, so keep the first.
    if (v < curve[best] - 1e-3) best = i;
    if (v > curve[worst] + 1e-3) worst = i;
  });
  return { best, worst };
}

/** Rated power per area, MW/km², when each turbine has spacing × spacing. */
export function density(farm: Farm, spacing: number): number {
  return farm.turbine.ratedKw / 1000 / Math.pow((spacing * farm.turbine.diameter) / 1000, 2);
}

/** Turbines after turning the farm clockwise, in diameters: x east, y north. */
export function turned(farm: Farm, layout: Layout, spacing: number, turn: number): [number, number][] {
  const a = (turn * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return farm.points[layout].map(([x, y]) => [(x * c + y * s) * spacing, (y * c - x * s) * spacing]);
}

/** Share of wind speed lost at a point, all wakes together. Positions in
 * diameters; `from` is the direction the wind comes from. */
export function wakeField(farm: Farm, model: Model, points: [number, number][], from: number) {
  const { behind, beside, deficit } = farm.wake;
  const grid = deficit[model];
  const [nx, reach] = behind;
  const [ny, width] = beside;
  const a = (from * Math.PI) / 180;
  const [dx, dy] = [-Math.sin(a), -Math.cos(a)];
  // PyWake adds Larsen wakes directly and the others as a root of squares.
  const linear = model === "GCL";
  return (x: number, y: number): number => {
    let sum = 0;
    for (const [px, py] of points) {
      const ex = x - px;
      const ey = y - py;
      const along = ex * dx + ey * dy;
      if (along <= 0 || along >= reach) continue;
      const across = Math.abs(ex * dy - ey * dx);
      if (across >= width) continue;
      const i = Math.sqrt(along / reach) * (nx - 1);
      const j = Math.sqrt(across / width) * (ny - 1);
      const i0 = Math.floor(i);
      const j0 = Math.floor(j);
      const fi = i - i0;
      const fj = j - j0;
      const at = i0 * ny + j0;
      const v =
        ((grid[at] * (1 - fj) + grid[at + 1] * fj) * (1 - fi) + (grid[at + ny] * (1 - fj) + grid[at + ny + 1] * fj) * fi) / 255;
      sum += linear ? v : v * v;
    }
    return Math.min(1, linear ? sum : Math.sqrt(sum));
  };
}

const COMPASS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
export const compass = (deg: number) => COMPASS[Math.round(deg / 22.5) % 16];

/** Direction the wind comes from most often. */
export function prevailing(rose: Rose): number {
  return rose.sectors.reduce((a, b) => (b.freqPct > a.freqPct ? b : a)).dirDeg;
}
