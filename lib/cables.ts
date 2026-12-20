/** Cables and roads of a farm: which turbines share a circuit, where the
 * substation goes, and the link to the grid. Straight lines, in metres. */
import { between } from "./distances";
import { inside } from "./sitePolygon";
import type { LayoutPoint } from "./types";

/** Spacing, in rotor diameters, at which the cost per kW equals the farm page's. Our assumption. */
export const REFERENCE_D = 7;
export const referenceRouteKm = (count: number, diameterM: number) => (REFERENCE_D * diameterM * count) / 1000;

/** Shortest network that joins every point, in metres (Prim's algorithm). */
export function networkM(points: LayoutPoint[]): number {
  if (points.length < 2) return 0;
  const far = points.map((p) => between(p, points[0]));
  const joined = points.map((_, i) => i === 0);
  let total = 0;
  for (let n = 1; n < points.length; n++) {
    const next = far.reduce((best, d, i) => (!joined[i] && (best < 0 || d < far[best]) ? i : best), -1);
    total += far[next];
    joined[next] = true;
    points.forEach((p, i) => (far[i] = Math.min(far[i], between(p, points[next]))));
  }
  return total;
}

/** Roads between the turbines, plus one reference spacing to the road outside. */
export const roadKm = (layout: LayoutPoint[], diameterM: number) => (layout.length ? (networkM(layout) + REFERENCE_D * diameterM) / 1000 : 0);

/** A cable between two turbines, or from turbine `a` to the substation when `b` is null. */
export type Span = { a: number; b: number | null; metres: number };
export type Circuit = { turbines: number[]; mw: number; km: number; spans: Span[] };

/** Repeats after the last; every circuit also has a number. Neighbours were
 * checked for colour blindness on white with the dataviz validator. */
export const CIRCUIT_COLORS = ["#2f73b8", "#e28a1e", "#8a5cc2", "#1ca89c"];

/** Most turbines on one cable. A turbine larger than the limit still gets a cable. */
export const perCircuit = (maxMw: number, ratedKw: number) => Math.max(1, Math.floor((maxMw * 1000) / ratedKw + 1e-9));

/** Groups the turbines into circuits that each run back to the substation
 * (Esau-Williams): start with a cable to every turbine, then keep making the
 * swap that saves the most, while no circuit carries more than `most` turbines. */
export function circuits(layout: LayoutPoint[], substation: LayoutPoint, most: number, ratedKw: number): Circuit[] {
  const n = layout.length;
  const home = layout.map((p) => between(p, substation));
  const gap = layout.map((p) => layout.map((q) => between(p, q)));
  const group = layout.map((_, i) => i);
  // A group is named after the turbine where its cable leaves for the substation.
  const members = layout.map((_, i) => [i]);
  const spans: Span[][] = layout.map(() => []);
  for (;;) {
    let save = 1e-9;
    let pick: [number, number] | null = null;
    for (let a = 0; a < n; a++) {
      const way = home[group[a]];
      const size = members[group[a]].length;
      for (let b = 0; b < n; b++) {
        if (group[a] !== group[b] && way - gap[a][b] > save && size + members[group[b]].length <= most) [save, pick] = [way - gap[a][b], [a, b]];
      }
    }
    if (!pick) break;
    const [a, b] = pick;
    const [from, to] = [group[a], group[b]];
    spans[to].push(...spans[from], { a, b, metres: gap[a][b] });
    members[to].push(...members[from]);
    for (const i of members[from]) group[i] = to;
    members[from] = [];
  }
  const angle = (g: number) => Math.atan2(layout[g].y - substation.y, layout[g].x - substation.x);
  return members
    .map((_, g) => g)
    .filter((g) => members[g].length)
    // Around the substation, so that neighbours get different colours.
    .sort((a, b) => angle(b) - angle(a))
    .map((g) => {
      const all: Span[] = [{ a: g, b: null, metres: home[g] }, ...spans[g]];
      return { turbines: members[g], mw: (members[g].length * ratedKw) / 1000, km: all.reduce((s, x) => s + x.metres, 0) / 1000, spans: all };
    });
}

/** Place for the substation that needs the least cable, at least a rotor diameter from every turbine. */
export function bestSpot(layout: LayoutPoint[], diameterM: number, most: number, boundary?: LayoutPoint[]): LayoutPoint {
  if (layout.length === 1) return { x: layout[0].x, y: Math.round(layout[0].y - 2 * diameterM) };
  const length = (p: LayoutPoint) => circuits(layout, p, most, 0).reduce((s, c) => s + c.km, 0);
  const clear = (p: LayoutPoint) => layout.every((q) => between(p, q) >= diameterM);
  const [xs, ys] = [layout.map((p) => p.x), layout.map((p) => p.y)];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  const middle = { x: Math.round(mean(xs)), y: Math.round(mean(ys)) };
  const step = Math.max(x1 - x0, y1 - y0) / 4;
  const starts = [middle, ...[1, 2, 3].flatMap((i) => [1, 2, 3].map((j) => ({ x: Math.round(x0 + ((x1 - x0) * i) / 4), y: Math.round(y0 + ((y1 - y0) * j) / 4) })))];
  let best: { at: LayoutPoint; km: number } | null = null;
  const look = (at: LayoutPoint, land: boolean) => {
    if (!clear(at) || (land && boundary && !inside(at, boundary))) return;
    const km = length(at);
    if (!best || km < best.km - 1e-9) best = { at, km };
  };
  const around = (p: LayoutPoint, r: number) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ x: Math.round(p.x + r * Math.cos((i * Math.PI) / 4)), y: Math.round(p.y + r * Math.sin((i * Math.PI) / 4)) }));
  // First inside the drawn site; a site too tight for that gets the best spot outside it.
  for (const land of [true, false]) {
    starts.forEach((p) => look(p, land));
    around(middle, 1.2 * diameterM).forEach((p) => look(p, land));
    if (best) {
      for (let r = step / 2; r > diameterM / 2; r /= 2) around((best as { at: LayoutPoint }).at, r).forEach((p) => look(p, land));
      return (best as { at: LayoutPoint }).at;
    }
  }
  return { x: middle.x, y: Math.round(y0 - 1.2 * diameterM) };
}

/** What one export cable to shore can carry, MW. Our assumption for 220 kV. */
export const EXPORT_MW = 300;

/** The user's choices. Null means the page's own choice. */
export type CableChoice = {
  substation: LayoutPoint | null;
  /** Offshore farms only: the circuits run to a substation on the coast. */
  onShore: boolean;
  grid: { at: LayoutPoint } | { km: number } | null;
  maxMw: number;
};

export type CablePlan = {
  /** The turbines this plan joins. */
  layout: LayoutPoint[];
  substation: LayoutPoint;
  /** The page chose the place. */
  auto: boolean;
  circuits: Circuit[];
  /** Cables between turbines and to the substation. */
  km: number;
  grid: LayoutPoint | null;
  gridKm: number;
  /** Where the link's length comes from. */
  gridFrom: "typed" | "map" | "shore" | null;
  /** Subsea cables side by side to the shore; 0 when the link is on land. */
  exports: number;
};

export function planCables(
  layout: LayoutPoint[], diameterM: number, ratedKw: number, choice: CableChoice,
  { atSea, shore, boundary }: { atSea: boolean; /** Nearest coast. */ shore: LayoutPoint | null; boundary?: LayoutPoint[] },
): CablePlan | null {
  if (!layout.length) return null;
  const most = perCircuit(choice.maxMw, ratedKw);
  const onShore = atSea && choice.onShore;
  const substation = choice.substation ?? (onShore && shore ? shore : bestSpot(layout, diameterM, most, boundary));
  const all = circuits(layout, substation, most, ratedKw);
  const typed = choice.grid && "km" in choice.grid ? choice.grid.km : null;
  const placed = choice.grid && "at" in choice.grid ? choice.grid.at : null;
  const grid = placed ?? (typed === null && atSea && !onShore ? shore : null);
  return {
    layout, substation, auto: choice.substation === null, circuits: all,
    km: all.reduce((s, c) => s + c.km, 0),
    grid,
    gridKm: typed ?? (grid ? between(substation, grid) / 1000 : 0),
    gridFrom: typed !== null ? "typed" : placed ? "map" : grid ? "shore" : null,
    exports: atSea && !onShore ? Math.ceil((layout.length * ratedKw) / 1000 / EXPORT_MW - 1e-9) : 0,
  };
}
