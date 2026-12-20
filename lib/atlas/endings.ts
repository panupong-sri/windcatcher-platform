/** The one finding each chapter hands to the next, worked out from its data. */
import { extremes } from "./layout";
import type { Costs } from "./lcoe";
import { delivered, LARGE, LAYERS, type Country } from "./maps";
import { costsOf, farmName, kwhCost, type Result } from "./sizes";
import type { Farms, Thailand } from "./thailand";

const pct = (v: number) => LAYERS.cf.format(v);

export function worldEnding(countries: Country[], costs: Costs): string {
  const order = countries.filter((c) => c.cells >= LARGE).sort((a, b) => b.cf.V80.top - a.cf.V80.top);
  const thai = order.find((c) => c.iso === "THA")!;
  const net = (c: Country) => pct(delivered(c.cf.V80.top, costs));
  return `On its windiest land Thailand gets ${net(thai)} from a V80, against ${net(order[0])} in ${order[0].name}. But that is an average of the whole country, and a few places do much better.`;
}

export function thailandEnding({ country }: Thailand, { farms }: Farms): string {
  const farm = farms.find((f) => f.name === "Huai Bong")!;
  return `Only ${((100 * country.windy["6"]) / country.km2).toFixed(1)}% of Thailand averages 6 m/s or more. Huai Bong, with ${farm.turbines} turbines, stands on some of that land, with an average wind of ${farm.ws.toFixed(1)} m/s.`;
}

export const labEnding = (cf: number, gwh: number) =>
  `With these settings one turbine averages ${pct(cf)} of full power and makes ${gwh.toFixed(1)} GWh a year. That is with nothing standing in front of it.`;

export function layoutEnding(curve: number[], count: number): string {
  const { best } = extremes(curve);
  return `Even at its best angle, this farm of ${count} turbines loses ${curve[best].toFixed(1)}% to wakes. Fewer, bigger turbines would cast fewer wakes.`;
}

export function sizesEnding(rows: Result[], mw: number, cost: ReturnType<typeof costsOf>): string {
  const cents = (r: Result) => kwhCost(r, mw, cost[r.id]);
  const order = [...rows].sort((a, b) => cents(a) - cents(b));
  const last = order[order.length - 1];
  return `Here the turbine alone moves the cost of a kWh from ${cents(last).toFixed(1)}¢ with ${farmName(last)} to ${cents(order[0]).toFixed(1)}¢ with ${farmName(order[0])}. How does that compare with everything else?`;
}
