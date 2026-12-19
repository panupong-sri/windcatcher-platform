/** Sentences worked out from the Thailand maps. */
import { costFactor, type Costs } from "./lcoe";
import { delivered, LAYERS, lcoeAt, type Layer, type View } from "./maps";
import { cents } from "./mapInsights";
import type { Farm, Farms, SlicePoint, Thailand } from "./thailand";

export const km2 = (v: number) => `${(v >= 1000 ? Math.round(v / 100) * 100 : v >= 100 ? Math.round(v / 10) * 10 : Math.round(v)).toLocaleString("en-US")} km²`;
const percent = (v: number) => (v > 0 && v < 0.1 ? `${(v * 100).toFixed(1)}%` : `${Math.round(v * 100)}%`);
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function thailandInsight({ country, provinces }: Thailand, layer: Layer, { turbine, costs }: View, extra: number): string {
  const net = (t: View["turbine"], land: View["land"]) => delivered(country.cf[t][land], costs);
  switch (layer) {
    case "ws": {
      const top = [...provinces].sort((a, b) => b.windy["6"] - a.windy["6"]).slice(0, 5);
      const held = top.reduce((s, p) => s + p.windy["6"], 0) / country.windy["6"];
      return `Only ${percent(country.windy["6"] / country.km2)} of Thailand, about ${km2(country.windy["6"])}, averages 6 m/s or more. Five provinces hold ${percent(held)} of it: ${top.map((p) => p.name).join(", ")}.`;
    }
    case "cf":
      return `On the windiest 10% of the country a V80 would average ${LAYERS.cf.format(net("V80", "top"))} of full power and the low-wind turbine ${LAYERS.cf.format(net("LOWWIND", "top"))}. On typical land they get ${LAYERS.cf.format(net("V80", "typical"))} and ${LAYERS.cf.format(net("LOWWIND", "typical"))}.`;
    case "lcoe": {
      const cost = (land: View["land"]) => lcoeAt(costFactor(costs, extra), net(turbine, land));
      return `Moving from typical land to the windiest 10% of the country cuts LCOE from ${cents(cost("typical"))} to ${cents(cost("top"))} per kWh, a factor of ${(cost("typical") / cost("top")).toFixed(1)}.`;
    }
    case "season": {
      const summer = (months: number[]) => [5, 6, 7].reduce((s, m) => s + months[m], 0) > [11, 0, 1].reduce((s, m) => s + months[m], 0);
      const windy = [...provinces].sort((a, b) => b.windy["6"] - a.windy["6"]).slice(0, 10);
      const best = (months: number[]) => MONTHS[months.indexOf(Math.max(...months))];
      const [a, b] = [windy.filter((p) => summer(p.months)), windy.filter((p) => !summer(p.months))];
      const peak = (p: (typeof windy)[number]) => `${p.name} in ${best(p.months)}`;
      return a.length && b.length
        ? `The two monsoons favour different places. Among the ten provinces with the most windy land, ${a.length} make more in June to August and ${b.length} in December to February. Wind peaks at ${peak(a[0])} and at ${peak(b[0])}, so farms in both would partly even each other out.`
        : `The ten provinces with the most windy land share one windy season, with a peak at ${peak(windy[0])}.`;
    }
  }
}

export function regionInsight(name: string, at: { km2: number; steep: number; land: number }, limit: number, country: Thailand["country"]): string {
  if (at.km2 < 1) return `No land in ${name} averages ${limit.toFixed(1)} m/s or more.`;
  const all = limit === 6 || limit === 7 ? country.windy[`${limit}`] : 0;
  return `${km2(at.km2)} of Thai land here averages ${limit.toFixed(1)} m/s or more, ${percent(at.km2 / at.land)} of the region${all ? ` and ${percent(at.km2 / all)} of all such land in Thailand` : ""}. ${at.steep / at.km2 < 0.005 ? "Almost none" : percent(at.steep / at.km2)} of it is in rugged hills, where building is hard and the wind model is less reliable.`;
}

export function sliceInsight(points: SlicePoint[]): string {
  const land = points.filter((p): p is { height: number; speed: number } => p.speed !== null);
  if (land.length < 20) return "This line crosses little or no Thai land. Pick another latitude.";
  const order = [...land].sort((a, b) => b.speed - a.speed);
  const n = Math.max(1, Math.round(land.length / 10));
  const mean = (list: typeof land, key: "height" | "speed") => list.reduce((s, p) => s + p[key], 0) / list.length;
  const [windy, calm] = [order.slice(0, n), order.slice(-n)];
  const [up, down] = [mean(windy, "height"), mean(calm, "height")];
  const gap = Math.round(Math.abs(up - down) / 10) * 10;
  const where = gap < 50 ? "at about the same height, so height is not the reason here" : `${gap} m ${up > down ? "higher" : "lower"}`;
  return `Along this line the windiest tenth averages ${mean(windy, "speed").toFixed(1)} m/s and the calmest ${mean(calm, "speed").toFixed(1)} m/s. The windy part lies ${where}.`;
}

/** Real capacity factor: the mean of the reported values. */
export const realOutput = (farm: Farm) => (farm.real ? farm.real.years.reduce((s, [, v]) => s + v, 0) / farm.real.years.length : NaN);
export const nationOutput = ({ gwh, mw }: Farms["nation"]) => (gwh * 1e5) / (mw * 8760);

/** Real farms where the model is too far off to leave unsaid. */
export const LIMIT = 5;
export const misses = ({ farms }: Farms, costs: Costs) =>
  farms.filter((f) => f.real && f.cf !== null && Math.abs(delivered(f.cf, costs) - realOutput(f)) > LIMIT);

export function realityInsight(farms: Farms, costs: Costs): string {
  const off = misses(farms, costs);
  const close = farms.farms.filter((f) => f.real && !off.includes(f));
  const parts = close.map((f) => `At ${f.name} the model is within ${LIMIT} points of real output.`);
  for (const f of off) {
    const net = delivered(f.cf!, costs);
    const wind = f.real!.wind;
    parts.push(
      `At ${f.name} it gives ${LAYERS.cf.format(net)} where the farm made about ${LAYERS.cf.format(realOutput(f))}.${wind ? ` Wind measured there was ${wind} m/s, against ${f.ws.toFixed(1)} m/s on the map, which explains part of it.` : ""}`,
    );
  }
  const { nation } = farms;
  parts.push(
    `For Thailand as a whole, farms with known turbine sizes (${percent(nation.knownMw / nation.mw)} of capacity) come to ${LAYERS.cf.format(delivered(nation.cf, costs))}, against ${LAYERS.cf.format(nationOutput(nation))} reported for all farms in ${nation.year}.`,
  );
  return parts.join(" ");
}

/** Shown beside every Thai LCOE while the model misses a real farm. */
export function costCaution(farms: Farms, costs: Costs): string {
  return misses(farms, costs)
    .map((f) => {
      const ratio = delivered(f.cf!, costs) / realOutput(f);
      return ratio > 1
        ? `Treat Thai costs as optimistic: at ${f.name} the model gives ${ratio.toFixed(1)} times the real energy, so each real kWh there costs about ${ratio.toFixed(1)} times what the map suggests.`
        : `Treat Thai costs as pessimistic: ${f.name} makes ${(1 / ratio).toFixed(1)} times the modelled energy.`;
    })
    .join(" ");
}
