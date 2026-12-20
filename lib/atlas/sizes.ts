/** Farms of the same power on the same land, from a few big turbines to many
 * small ones. Wake losses come from sizes.json, by wind speed and averaged over
 * every direction; here they meet a place's wind. */
import { MODELS, type Model, type Rose } from "./layout";
import { costFactor, DEFAULT_COSTS } from "./lcoe";
import { buildCost } from "./turbineCost";
import { HOURS, ratedKw, specificPower, type Turbine, type TurbineFile } from "./wind";

export type SizeId = "DTU10MW" | "LOWWIND" | "V80" | "V52";
export type Tower = "own" | "same";
/** Build costs estimated by size, rotor and tower, or the same for every turbine. */
export type CostBasis = "size" | "same";
/** Hub of every turbine when towers are made equal, m. */
export const SAME_HUB = 120;
/** Budget of the cost comparison, $. */
export const BUDGET = 10e6;

export type SizeFarm = {
  mw: number;
  turbine: SizeId;
  /** Positions on a square of side 1. */
  points: [number, number][];
  /** Share lost, by [density][speed]. */
  loss: Record<Model, number[][]>;
};
export type SizeFile = { ws: number[]; densities: number[]; ti: number; farms: SizeFarm[] };

export type Case = { mw: number; density: number; tower: Tower; model: Model };
export type Result = {
  id: SizeId;
  turbine: Turbine;
  points: [number, number][];
  hub: number;
  /** GWh a year for exactly the chosen MW, before and after wakes. */
  gross: number;
  net: number;
  /** Net energy under the gentlest and harshest of the four wake models. */
  range: [number, number];
  /** Wake loss and capacity factor, %. */
  loss: number;
  cf: number;
  /** Change against the V80 farm, GWh: the parts add up to the net change. */
  why: { tower: number; machine: number; wakes: number };
};

/** GWh a year of 1 MW at each wind speed, without wakes. */
function energy(file: SizeFile, curves: TurbineFile, turbine: Turbine, rose: Rose, hub: number): number[] {
  const up = Math.pow(hub / rose.height!, rose.at100!.shear);
  const half = (file.ws[1] - file.ws[0]) / 2;
  const step = curves.ws[1] - curves.ws[0];
  const total = rose.sectors.reduce((s, x) => s + x.freqPct, 0);
  const rated = ratedKw(turbine);
  return file.ws.map((u) => {
    const share = rose.sectors.reduce((sum, s) => {
      const below = (v: number) => 1 - Math.exp(-Math.pow(v / (s.weibullA * up), s.weibullK));
      return sum + (s.freqPct / total) * (below(u + half) - below(u - half));
    }, 0);
    return (share * HOURS * turbine.powerKw[Math.round(u / step)]) / rated / 1000;
  });
}

const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);

/** All farms of one size, biggest turbine first. */
export function compare(file: SizeFile, curves: TurbineFile, rose: Rose, { mw, density, tower, model }: Case): Result[] {
  const d = file.densities.indexOf(density);
  const of = (id: SizeId) => curves.turbines.find((t) => t.id === id)!;
  const v80 = of("V80");
  const hubOf = (t: Turbine) => (tower === "own" ? t.hubHeight : SAME_HUB);
  const rows = file.farms
    .filter((f) => f.mw === mw)
    .map((f) => {
      const turbine = of(f.turbine);
      const hub = hubOf(turbine);
      const free = energy(file, curves, turbine, rose, hub).map((e) => e * mw);
      const net = (m: Model) => sum(free.map((e, u) => e * (1 - f.loss[m][d][u])));
      const all = MODELS.map((m) => net(m.id));
      const gross = sum(free);
      return {
        id: f.turbine, turbine, points: f.points, hub, gross, net: net(model),
        range: [Math.min(...all), Math.max(...all)] as [number, number],
        loss: 100 * (1 - net(model) / gross),
        cf: (100 * net(model) * 1000) / (mw * HOURS),
        // A V80 raised to this turbine's hub.
        raised: sum(energy(file, curves, v80, rose, hub)) * mw,
      };
    });
  const base = rows.find((r) => r.id === "V80")!;
  return rows.map(({ raised, ...r }) => ({
    ...r,
    why: { tower: raised - base.gross, machine: r.gross - raised, wakes: base.gross - base.net - (r.gross - r.net) },
  }));
}

/** Build cost of each turbine, $/kW: the ones moved by hand, else the basis. */
export const costsOf = (rows: Result[], basis: CostBasis, moved: Partial<Record<SizeId, number>> = {}) =>
  Object.fromEntries(
    rows.map((r) => [r.id, moved[r.id] ?? (basis === "size" ? buildCost(r.turbine, r.hub) : DEFAULT_COSTS.capex)]),
  ) as Record<SizeId, number>;

/** MW that the budget buys at a price in $/kW. Parts of a turbine count. */
export const mwFor = (cost: number) => BUDGET / cost / 1000;

/** GWh a year from those MW, each making what it makes in the farm of `mw`. */
export const perBudget = (r: Result, mw: number, cost: number) => mwFor(cost) * (r.net / mw);

/** US cents per kWh over the farm's life: building and upkeep, after wakes but before other losses. */
export const kwhCost = (r: Result, mw: number, cost: number) => costFactor({ ...DEFAULT_COSTS, capex: cost }) / ((r.net / mw) * 1000);

export const farmName = (r: Result) => `${r.points.length} × ${r.turbine.name.replace("Vestas ", "")}`;
const gwh = (v: number) => `${v.toFixed(v < 100 ? 1 : 0)} GWh`;
const pct = (v: number) => `${Math.round(v * 100)}%`;
const ranked = (rows: Result[], value: (r: Result) => number) => [...rows].sort((a, b) => value(b) - value(a));
const find = (rows: Result[], id: SizeId) => rows.find((r) => r.id === id)!;

const more = (ratio: number) => (ratio >= 1.5 ? `${ratio.toFixed(1)} times as much as` : `${pct(ratio - 1)} more than`);

export function sizeInsight(rows: Result[], place: string): string {
  const [first, second] = ranked(rows, (r) => r.net);
  const [big, small] = [find(rows, "DTU10MW"), find(rows, "V52")];
  const text = `In ${place}'s wind, ${farmName(first)} would make the most: ${gwh(first.net)} a year, ${pct(first.net / second.net - 1)} more than ${farmName(second)}.`;
  const loading = (r: Result) => `${specificPower(r.turbine).toFixed(0)} W/m²`;
  const why =
    first.id === "LOWWIND"
      ? ` The biggest turbine doesn't win, because the low-wind one has more rotor for each kW: ${loading(first)} against ${loading(big)}.`
      : "";
  return `${text}${why} Among the three with equal rotor loading, ${farmName(big)} would make ${more(big.net / small.net)} ${farmName(small)}.`;
}

export function whyInsight(rows: Result[], tower: Tower): string {
  const [big, base, small] = [find(rows, "DTU10MW"), find(rows, "V80"), find(rows, "V52")];
  if (tower === "same") {
    const all = [big, base, small].map((r) => r.gross);
    return `With every hub at ${SAME_HUB} m, size alone hardly matters before wakes: the three turbines with equal rotor loading are within ${Math.max(1, Math.ceil(100 * (Math.max(...all) / Math.min(...all) - 1)))}% of each other. Fewer turbines still lose less to wakes: ${big.loss.toFixed(1)}% for ${farmName(big)} against ${small.loss.toFixed(1)}% for ${farmName(small)}.`;
  }
  const { tower: t, machine, wakes } = big.why;
  const signed = (v: number) => `${v < 0 ? "−" : "+"}${gwh(Math.abs(v))}`;
  return `From ${farmName(base)} to ${farmName(big)}: ${signed(t)} from the taller tower, ${signed(machine)} from the machine and ${signed(wakes)} from smaller wake losses. Give every turbine the same tower to see what size does on its own.`;
}

const SAY: Record<SizeId, string> = { DTU10MW: "DTU 10 MW", LOWWIND: "low-wind turbine", V80: "V80", V52: "V52" };
const change = (ratio: number) =>
  Math.abs(ratio - 1) < 0.005 ? "about the same" : ratio >= 1.5 ? `${ratio.toFixed(1)} times the` : `${pct(Math.abs(ratio - 1))} ${ratio > 1 ? "more" : "less"}`;

export function budgetInsight(rows: Result[], mw: number, cost: Record<SizeId, number>): string {
  const budget = `$${BUDGET / 1e6} million`;
  const size = (r: Result) => `${mwFor(cost[r.id]).toFixed(1)} MW`;
  if (new Set(rows.map((r) => cost[r.id])).size === 1)
    return `At one price for all, ${budget} buys the same ${size(rows[0])} of every turbine, so the order is the same as in step 1.`;
  const [first] = ranked(rows, (r) => perBudget(r, mw, cost[r.id]));
  const [most] = ranked(rows, (r) => r.net);
  const cheapest = [first, ...rows].reduce((a, b) => (cost[b.id] < cost[a.id] ? b : a));
  if (cheapest.id !== first.id)
    return `The ${SAY[cheapest.id]} has the lowest price, so ${budget} buys the most of it: ${size(cheapest)}, against ${size(first)} of the ${SAY[first.id]}. But each MW of the ${SAY[first.id]} makes ${change(first.net / cheapest.net)} energy, so it comes out ahead.`;
  const why = most.id === first.id ? "Each MW of it also makes the most energy, so it comes out ahead twice over." : `Each MW of the ${SAY[most.id]} makes more energy, but not enough to make up for its price.`;
  return `The ${SAY[first.id]} has the lowest price, so ${budget} buys the most of it: ${size(first)}. ${why}`;
}

export function kwhInsight(rows: Result[], mw: number, cost: Record<SizeId, number>): string {
  const cents = (r: Result) => kwhCost(r, mw, cost[r.id]);
  const show = (r: Result) => `${cents(r).toFixed(1)}¢`;
  const [first] = ranked(rows, (r) => -cents(r));
  const big = find(rows, "DTU10MW");
  const [small] = ranked([find(rows, "V80"), find(rows, "V52")], (r) => -cents(r));
  const gap = cents(big) / cents(small) - 1;
  const verdict = Math.abs(gap) < 0.01 ? "Big and small come out about level here" : gap < 0 ? "Big beats small here" : "Going bigger doesn't pay here";
  const rotor = first.id === "LOWWIND" ? " It wins on its big rotor for each kW, not on its size." : "";
  return `The ${SAY[first.id]} makes the cheapest power, at ${show(first)} per kWh.${rotor} ${verdict}: ${show(big)} for ${farmName(big)} against ${show(small)} for ${farmName(small)}. The DTU farm makes ${change(big.net / small.net)} energy and costs ${change(cost.DTU10MW / cost[small.id]).replace("times the", "times as much")} to build.`;
}
