import { compass, extremes, LAYOUTS, type Layout, type Petal } from "./layout";

/** Short findings worked out from the numbers on screen. */

export const pct = (v: number) => `${v.toFixed(1)}%`;
/** Turning less than this, in points of wake loss, isn't worth a claim. */
const FLAT = 0.5;

export function turnInsight(curve: number[], freeGwh: number): string {
  const { best, worst } = extremes(curve);
  const gain = curve[worst] - curve[best];
  if (gain < FLAT) return `Turning this farm changes almost nothing here: the loss stays near ${pct(curve[best])} at any angle.`;
  return `The same turbines on the same land lose ${pct(curve[worst])} turned ${worst}° and ${pct(curve[best])} turned ${best}°. That is worth ${((gain / 100) * freeGwh).toFixed(1)} GWh a year.`;
}

/** Whether the four wake models pick a similar angle. */
export function modelInsight(curves: number[][], turn: number): string {
  const now = curves.map((c) => c[turn]);
  const spread = `At ${turn}°, the four models give ${pct(Math.min(...now))} to ${pct(Math.max(...now))}.`;
  if (curves.some((c) => c[extremes(c).worst] - c[extremes(c).best] < FLAT)) return spread;
  // Cost of trusting any one model's best angle, judged by the others.
  const regret = Math.max(...curves.flatMap((a) => curves.map((b) => b[extremes(a).best] - b[extremes(b).best])));
  return regret < 1
    ? `${spread} They disagree on the loss but agree on the angle: any model's best angle is within ${Math.max(0.1, regret).toFixed(1)} points of the others' best.`
    : `${spread} They also disagree on the best angle, by up to ${regret.toFixed(1)} points of loss.`;
}

export function roseInsight(petals: Petal[]): string {
  const free = petals.reduce((s, p) => s + p.free, 0);
  const lost = petals.reduce((s, p) => s + p.lost, 0);
  const most = Math.max(...petals.map((p) => p.lost));
  // A regular farm in even wind has several equally costly directions.
  const worst = petals.filter((p) => p.lost > 0.97 * most);
  const add = (key: "free" | "lost") => worst.reduce((s, p) => s + p[key], 0);
  const shareLost = (100 * add("lost")) / lost;
  const shareFree = (100 * add("free")) / free;
  const names = worst.map((p) => compass(p.dirDeg));
  const from = `Wind from ${names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0]}`;
  if (worst.length > 4 || shareLost / worst.length < 1.5 * (100 / petals.length)) return "No single direction stands out: the loss is spread around the compass.";
  return `${from} brings ${shareFree.toFixed(0)}% of the energy and causes ${shareLost.toFixed(0)}% of the wake loss. In that wind the farm loses ${pct((100 * add("lost")) / add("free"))}.`;
}

/** How much wider the farm would have to be to match a good turn. `rows` holds
 * loss at each spacing for the current, and the best, angle. */
export function spacingInsight(spacings: number[], now: number[], best: number[], spacing: number): string {
  const i = spacings.indexOf(spacing);
  if (now[i] - best[i] < FLAT) {
    const last = spacings.length - 1;
    if (i === last) return `This is the widest spacing here, at ${pct(now[i])} loss.`;
    const land = Math.pow(spacings[last] / spacing, 2);
    return `Turning would gain little here. Going from ${spacing} to ${spacings[last]} diameters would cut the loss from ${pct(now[i])} to ${pct(now[last])}, but needs ${land.toFixed(1)} times the land.`;
  }
  const match = spacings.findIndex((_, j) => j > i && now[j] <= best[i]);
  const start = `Turning the farm cuts the loss from ${pct(now[i])} to ${pct(best[i])} without using more land.`;
  if (match < 0) return `${start} No spacing up to ${spacings[spacings.length - 1]} diameters does that at the current angle.`;
  return `${start} Spacing alone would need ${spacings[match]} diameters, or ${Math.pow(spacings[match] / spacing, 2).toFixed(1)} times the land.`;
}

export type Range = { layout: Layout; best: number; worst: number; now: number };
const nameOf = (id: Layout) => LAYOUTS.find((l) => l.id === id)!.name.toLowerCase();

export function rankInsight(here: Range[], even: Range[]): string {
  const widest = here.reduce((a, b) => (b.worst - b.best > a.worst - a.best ? b : a));
  const grids = (rows: Range[]) => rows.filter((r) => r.layout !== "row");
  const gap = (rows: Range[]) => Math.max(...rows.map((r) => r.best)) - Math.min(...rows.map((r) => r.best));
  const evenGap = gap(grids(even));
  const head = `In even wind the three grids finish within ${Math.max(0.1, evenGap).toFixed(1)} points of each other.`;
  if (widest.worst - widest.best < FLAT) return head;
  const what = widest.worst - widest.best < 5 ? "the angle matters a little" : "the angle decides";
  return `${head} In this wind ${what}: the ${nameOf(widest.layout)} layout ranges from ${pct(widest.best)} to ${pct(widest.worst)}.`;
}
