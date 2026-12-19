/** Sentences worked out from what the world map is showing. */
import { costFactor, IRENA_2024 } from "./lcoe";
import { CLASS_III, countryValue, delivered, LARGE, LAYERS, lcoeAt, type Country, type Layer, type View, type World } from "./maps";

const pct = (share: number) => {
  const v = share * 100;
  return v > 0 && v < 1 ? "under 1%" : v > 99 && v < 100 ? "over 99%" : `${Math.round(v)}%`;
};
const capital = (s: string) => s[0].toUpperCase() + s.slice(1);
export const cents = (v: number) => `${v.toFixed(1)}¢`;

/** Round LCOE limit used in the text, cents per kWh. */
export const CHEAP = 5;

/** Share of weight whose value passes a test. */
export function share(values: ArrayLike<number>, weights: number[], test: (v: number) => boolean): number {
  let hit = 0;
  let all = 0;
  for (let i = 0; i < values.length; i++) {
    if (!Number.isFinite(values[i])) continue;
    all += weights[i];
    if (test(values[i])) hit += weights[i];
  }
  return all ? hit / all : 0;
}

/** The value that a share `q` of the weight stays below. */
export function quantile(values: ArrayLike<number>, weights: number[], q: number): number {
  const order = Array.from(values, (v, i) => [v, weights[i]] as const)
    .filter(([v]) => Number.isFinite(v))
    .sort((a, b) => a[0] - b[0]);
  const limit = order.reduce((s, [, w]) => s + w, 0) * q;
  let run = 0;
  for (const [v, w] of order) if ((run += w) >= limit) return v;
  return NaN;
}

const landName = { typical: "typical land", top: "the windiest 10% of land" };

export function worldInsight(input: {
  world: World;
  layer: Layer;
  view: View;
  values: ArrayLike<number>;
  weights: number[];
  countries: Country[];
  financed: boolean;
}): string {
  const { world, layer, view, values, weights, countries, financed } = input;
  const { cells } = world;
  const median = quantile(values, weights, 0.5);
  const thai = countries.find((c) => c.iso === "THA");
  switch (layer) {
    case "ws": {
      const typical = quantile(cells.ws, weights, 0.5);
      const gain = quantile(cells.wsTop.map((v, i) => v - cells.ws[i]), weights, 0.5);
      return `On ${landName[view.land]} the median wind is ${LAYERS.ws.format(median)}. Within the same map cell, the windiest 10% is usually ${gain.toFixed(1)} m/s faster than the average of ${typical.toFixed(1)} m/s. ${thai ? `In Thailand that step takes a V80 from ${LAYERS.cf.format(delivered(thai.cf.V80.typical, view.costs))} to ${LAYERS.cf.format(delivered(thai.cf.V80.top, view.costs))} of full power.` : ""}`;
    }
    case "cf": {
      const { V80, LOWWIND } = cells.cf;
      const ratio = quantile(LOWWIND[view.land].map((v, i) => v / V80[view.land][i]), weights, 0.5);
      const net = (c: Country, t: View["turbine"]) => LAYERS.cf.format(delivered(c.cf[t][view.land], view.costs));
      const strong = share(view.land === "top" ? cells.wsTop : cells.ws, weights, (v) => v > CLASS_III);
      return `For half of all land, the low-wind turbine makes at least ${ratio.toFixed(1)} times the energy per kW of the V80.${thai ? ` In Thailand it lifts the average from ${net(thai, "V80")} to ${net(thai, "LOWWIND")}.` : ""} Such turbines are usually built for winds up to about ${CLASS_III} m/s, and ${pct(strong)} of land here is windier than that.`;
    }
    case "lcoe": {
      const cheap = share(values, weights, (v) => v < CHEAP);
      if (!financed) {
        return `${capital(pct(cheap))} of land comes in under ${CHEAP}¢ per kWh, and the median is ${cents(median)}. For scale, the average wind farm finished in 2024 made power for ${cents(IRENA_2024.lcoe)} (IRENA), on sites that developers chose for their wind.`;
      }
      // What each one does on its own, over the middle half of the land.
      const plain = costFactor(view.costs);
      const net = cells.cf[view.turbine][view.land].map((v) => delivered(v, view.costs));
      const factors = countries.map((c) => (c.extra === undefined ? NaN : costFactor(view.costs, c.extra)));
      const land = cells.owner.map((o) => factors[o]);
      const spread = (v: number[]) => quantile(v, weights, 0.75) / quantile(v, weights, 0.25);
      const wind = spread(net);
      const money = spread(land);
      const before = share(net.map((v, i) => (Number.isNaN(land[i]) ? NaN : lcoeAt(plain, v))), weights, (v) => v < CHEAP);
      return `Country financing cuts the land under ${CHEAP}¢ per kWh from ${pct(before)} to ${pct(cheap)}. Across the middle half of the world's land, a windier place cuts the cost by a factor of ${wind.toFixed(1)} and cheaper financing by ${money.toFixed(1)}. ${wind > money ? "For wind power, the place matters more than the loan." : "Here the loan matters more than the place."}`;
    }
    case "season": {
      const steady = share(values, weights, (v) => v < 2);
      const steep = share(values, weights, (v) => v >= 4);
      return `On ${pct(steady)} of land the best month makes less than twice the worst. On ${pct(steep)} it makes 4 times or more, so wind there needs a partner for the calm months.`;
    }
  }
}

/** Countries in order, best first, leaving out small ones and gaps. */
export function ranking(countries: Country[], layer: Layer, view: View, financed: boolean): { country: Country; value: number }[] {
  return countries
    .filter((c) => c.cells >= LARGE)
    .map((country) => ({ country, value: countryValue(country, layer, view, financed ? country.extra : 0) }))
    .filter((r) => Number.isFinite(r.value))
    .sort((a, b) => (LAYERS[layer].better === "low" ? a.value - b.value : b.value - a.value));
}

export function rankInsight(countries: Country[], layer: Layer, view: View, financed: boolean): string {
  const list = ranking(countries, layer, view, financed);
  const at = list.findIndex((r) => r.country.iso === "THA");
  if (at < 0 || !list.length) return "";
  const { format } = LAYERS[layer];
  const thai = list[at];
  const text = `Thailand is ${at + 1} of ${list.length} with ${format(thai.value)}. ${list[0].country.name} leads with ${format(list[0].value)}.`;
  if (layer === "season" || view.land === "top") {
    return layer === "season" ? text : `${text} On typical land Thailand would have ${format(countryValue(thai.country, layer, { ...view, land: "typical" }, financed ? thai.country.extra : 0))}.`;
  }
  return `${text} On its windiest 10% of land Thailand reaches ${format(countryValue(thai.country, layer, { ...view, land: "top" }, financed ? thai.country.extra : 0))}.`;
}

const NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** rows: latitude of each grid row. months: rowMonths(). */
export function latitudeInsight(rows: number[], months: number[][]): string {
  const band = (lo: number, hi: number) => {
    const mean = months.map((m) => {
      const inside = m.filter((v, r) => rows[r] >= lo && rows[r] < hi && Number.isFinite(v));
      return inside.reduce((a, v) => a + v, 0) / inside.length;
    });
    const best = mean.indexOf(Math.max(...mean));
    const worst = mean.indexOf(Math.min(...mean));
    return { best: NAMES[best], worst: NAMES[worst], ratio: (mean[best] / mean[worst]).toFixed(1) };
  };
  const north = band(50, 60);
  const tropics = band(5, 20);
  return `Between 50°N and 60°N, ${north.best} makes ${north.ratio} times as much as ${north.worst}. In the northern tropics (5°N to 20°N), ${tropics.best} is best and ${tropics.worst} weakest. This is an average around the globe, so single countries differ.`;
}
