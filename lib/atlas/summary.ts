/** What moves the cost of a Thai kWh: one choice changed at a time. */
import { costFactor, type Costs } from "./lcoe";
import { delivered, lcoeAt } from "./maps";
import type { Thailand } from "./thailand";
import { buildCost } from "./turbineCost";
import { atHeight, capacityFactor, type TurbineFile, type Wind } from "./wind";

export type Choice = {
  id: "place" | "turbine" | "money" | "tower" | "angle";
  name: string;
  /** What the dearer and the cheaper end stand for. */
  from: string;
  to: string;
  /** Cents per kWh at each end. */
  dear: number;
  cheap: number;
};

const HUB = 100;
export const TOWERS = [80, 120] as const;

export function costChoices({ country, extra, costs, file, wind, angle }: {
  country: Thailand["country"];
  /** Thai financing, points on the discount rate. */
  extra: number;
  costs: Costs;
  file: TurbineFile;
  /** Steadiness and growth with height, taken from Huai Bong. */
  wind: Wind;
  /** Wake loss at the best and the worst angle, %. */
  angle: { best: number; worst: number };
}): { base: number; choices: Choice[] } {
  const of = (id: string) => file.turbines.find((t) => t.id === id)!;
  const v80 = of("V80");
  const cents = (cf: number, { price = 1, points = 0 } = {}) =>
    lcoeAt(costFactor({ ...costs, capex: costs.capex * price }, points), delivered(cf, costs));
  const { typical, top } = country.cf.V80;
  const base = cents(top);
  // Both prices against the V80 on the maps' 100 m tower, so the base matches the maps.
  const price = (id: string, hub: number) => buildCost(of(id), hub) / buildCost(v80, HUB);
  const windy = { ...wind, mean: country.wsTop };
  const tower = (hub: number) => {
    const cf = (h: number) => capacityFactor(file.ws, v80, atHeight(windy, h), wind.k);
    return cents((top * cf(hub)) / cf(HUB), { price: price("V80", hub) });
  };
  // The base farm sits halfway between the two angles.
  const middle = 1 - (angle.best + angle.worst) / 200;
  const turned = (loss: number) => cents((top * (1 - loss / 100)) / middle);
  const row = (id: Choice["id"], name: string, a: [string, number], b: [string, number]): Choice => {
    const [[from, dear], [to, cheap]] = a[1] >= b[1] ? [a, b] : [b, a];
    return { id, name, from, to, dear, cheap };
  };
  const choices = [
    row("place", "Place", ["Typical land", cents(typical)], ["Windiest 10%", base]),
    row("turbine", "Turbine", ["Vestas V80", base], ["Low-wind 3.35 MW", cents(country.cf.LOWWIND.top, { price: price("LOWWIND", HUB) })]),
    row("money", "Financing", ["Thai financing", cents(top, { points: extra })], ["Same as everywhere", base]),
    row("tower", "Tower", [`${TOWERS[0]} m`, tower(TOWERS[0])], [`${TOWERS[1]} m`, tower(TOWERS[1])]),
    row("angle", "Farm angle", ["Worst angle", turned(angle.worst)], ["Best angle", turned(angle.best)]),
  ];
  return { base, choices: choices.sort((a, b) => b.dear / b.cheap - a.dear / a.cheap) };
}

const cut = (c: Choice) => `${Math.round((1 - c.cheap / c.dear) * 100)}%`;
const money = (v: number) => `${v.toFixed(1)}¢`;
const SAY: Record<Choice["id"], string> = {
  place: "where you build",
  turbine: "which turbine you choose",
  money: "what the loan costs",
  tower: "how tall the tower is",
  angle: "which way the farm faces",
};

export function choicesInsight(choices: Choice[]): string {
  const [first, second] = choices;
  const last = choices[choices.length - 1];
  return `What moves the cost most is ${SAY[first.id]}: it cuts a kWh from ${money(first.dear)} to ${money(first.cheap)}, or by ${cut(first)}. Next is ${SAY[second.id]}, at ${cut(second)}. The smallest is ${SAY[last.id]}, at ${cut(last)}.`;
}
