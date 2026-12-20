/** The story of one turbine at one site, in plain sentences. */
import { DAWN, DUSK, peakHours, spanName } from "./atlas/daily";
import { CALM } from "./atlas/windYear";
import type { DirectionEnergy, PowerYear, SimulateResponse, SiteDetails, WindYear } from "./types";

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const DIRECTIONS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];

const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
const indexOfMax = (v: number[]) => v.indexOf(Math.max(...v));
const indexOfMin = (v: number[]) => v.indexOf(Math.min(...v));

/** 23.4 GWh, 2,340 MWh or 234 kWh, so small turbines don't all read 0. Numbers
 * that are compared take the unit of the largest, `like`. */
export function energyText(mwh: number, like = mwh): string {
  if (like >= 10_000) return `${(mwh / 1000).toLocaleString("en", { maximumFractionDigits: 1 })} GWh`;
  if (like > 0 && like < 1) return `${(mwh * 1000).toFixed(mwh < 0.01 ? 1 : 0)} kWh`;
  return `${mwh.toLocaleString("en", { maximumFractionDigits: mwh < 100 ? 1 : 0 })} MWh`;
}

/** Mean, lowest and highest energy of each month over the years. */
export function monthStats(monthlyMwh: number[][]) {
  return MONTHS.map((_, m) => {
    const years = monthlyMwh.map((y) => y[m]);
    return { mean: sum(years) / years.length, low: Math.min(...years), high: Math.max(...years) };
  });
}

/** Midnight on a day of a year, counted from 0. */
export const dateOf = (year: number, day: number) => new Date(Date.UTC(year, 0, day + 1));
export const dateText = (year: number, day: number) =>
  dateOf(year, day).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Days below CALM % of full power: how many a year, and the longest run. */
export function calmDays({ dailyKw }: PowerYear, years: number[], ratedKw: number) {
  const days = dailyKw.flatMap((y, i) => y.map((kw, day) => ({ calm: kw !== null && kw < (CALM / 100) * ratedKw, year: years[i], day })));
  let run = 0;
  const longest = { days: 0, start: "" };
  days.forEach((d, i) => {
    run = d.calm ? run + 1 : 0;
    if (run > longest.days) {
      const first = days[i - run + 1];
      longest.days = run;
      longest.start = dateText(first.year, first.day);
    }
  });
  return { perYear: days.filter((d) => d.calm).length / years.length, longest };
}

/** Catalog labels read "Vestas V80 — 2.0 MW". */
export const shortName = (label: string) => label.split(" — ")[0].replace(/ \(.*\)$/, "");

export function siteSummary(d: SiteDetails, ratedKw: number): string[] {
  const months = monthStats(d.farm.monthlyMwh).map((m) => m.mean);
  const total = sum(months);
  if (total <= 0) return ["The wind here is too weak for this turbine: it makes no energy in any month."];

  const best = indexOfMax(months);
  const low = indexOfMin(months);
  const out = [
    `${MONTHS[best]} is the strongest month with ${energyText(months[best])} in an average year, and ${MONTHS[low]} the weakest with ${energyText(months[low], months[best])}.`,
  ];

  const hours = Array.from({ length: 24 }, (_, h) => sum(d.farm.hourKw.map((m, i) => m[h] * DAYS[i])));
  const night = Math.round((100 * sum(hours.filter((_, h) => h >= DUSK || h < DAWN))) / sum(hours));
  const peak = peakHours(hours);
  out.push(
    peak.best.mean < peak.worst.mean * 1.1
      ? `The hour of the day hardly matters: night (${DUSK}:00 to 06:00) brings ${night}% of the energy.`
      : `The best hours are ${spanName(peak.best.start)} and the weakest ${spanName(peak.worst.start)}. Night (${DUSK}:00 to 06:00) brings ${night}% of the energy.`
  );

  const calm = calmDays(d.farm, d.years, ratedKw);
  out.push(
    calm.longest.days === 0
      ? `No day averaged below ${CALM}% of full power.`
      : `About ${Math.max(1, Math.round(calm.perYear))} ${Math.round(calm.perYear) <= 1 ? "day" : "days"} a year average below ${CALM}% of full power. ` +
        (calm.longest.days === 1 ? "They never came two in a row." : `The longest run was ${calm.longest.days} days, from ${calm.longest.start}.`)
  );

  const top = d.comparison?.[0];
  const own = d.comparison?.find((c) => c.chosen);
  if (own && top) {
    const cf = (c: { capacityFactorPct: number }) => `${c.capacityFactorPct.toFixed(1)}%`;
    out.push(
      own === top
        ? `No catalog turbine has a higher capacity factor here than the ${shortName(own.label)}, at ${cf(own)}.`
        : `The ${shortName(top.label)} has the highest capacity factor here, ${cf(top)}, against ${cf(own)} for the ${shortName(own.label)}.`
    );
  }
  return out;
}

const known = (v: (number | null)[]) => v.filter((x) => x !== null);
const average = (v: (number | null)[]) => sum(known(v)) / Math.max(1, known(v).length);

/** The seasons of the wind: the windiest and calmest month, and the windiest day. */
export function clockInsight(wind: WindYear, years: number[]): string {
  const months = wind.hourWs.map(average);
  const [best, low] = [indexOfMax(months), indexOfMin(months)];
  const days = wind.daily.flatMap(({ ws }, i) => ws.map((v, day) => ({ v: v ?? 0, year: years[i], day })));
  const top = days.reduce((a, b) => (b.v > a.v ? b : a));
  const season =
    months[best] < months[low] * 1.15
      ? `The wind hardly changes with the season: months average ${months[low].toFixed(1)} to ${months[best].toFixed(1)} m/s.`
      : `${MONTHS[best]} is the windiest month at ${months[best].toFixed(1)} m/s on average, and ${MONTHS[low]} the calmest at ${months[low].toFixed(1)} m/s.`;
  return `${season} The windiest day was ${dateText(top.year, top.day)}, at ${top.v.toFixed(1)} m/s.`;
}

/** How one month differs from the whole year. */
export function monthInsight(wind: WindYear, month: number): string {
  const speed = average(wind.hourWs[month]);
  const diff = Math.round(100 * (speed / Math.max(average(wind.yearHourWs), 1e-6) - 1));
  const petals = wind.rosePct[month].map(sum);
  const main = indexOfMax(petals);
  const usual = indexOfMax(wind.yearRosePct);
  // Three petals of sixteen, so 67 degrees.
  const near = Math.round(sum([15, 0, 1].map((d) => petals[(main + d) % 16])));
  const than = Math.abs(diff) < 3 ? "about the same as the whole year" : `${Math.abs(diff)}% ${diff > 0 ? "above" : "below"} the whole year`;
  const turned = Math.min(Math.abs(main - usual), 16 - Math.abs(main - usual)) >= 3 ? ` Over the whole year ${DIRECTIONS[usual]} is most common.` : "";
  return `${speed.toFixed(1)} m/s on average, ${than}. ${near}% of hours blow from around ${DIRECTIONS[main]}.${turned}`;
}

/** Compass name of any angle. */
export const directionName = (deg: number) => DIRECTIONS[Math.round(deg / 22.5) % 16];

const WINDOW = 4; // 5-degree bars on each side, so 45 degrees in all

/** The 45 degrees with the most of something, and their share of the total. */
export function mainDirection(bars: DirectionEnergy[], value: (b: DirectionEnergy) => number) {
  const n = bars.length;
  const around = bars.map((_, i) => sum(Array.from({ length: 2 * WINDOW + 1 }, (_, k) => value(bars[(i + k - WINDOW + n) % n]))));
  const i = indexOfMax(around);
  return { wdDeg: bars[i].wdDeg, share: around[i] / Math.max(sum(bars.map(value)), 1e-12) };
}

/** What wakes cost the farm: when, where and from which direction. */
export function wakeSummary(result: SimulateResponse, loss: number[]): string[] {
  const { perTurbine, aepByWd, wakeLossPct } = result;
  const lost = (result.farmAepNoWakeGwh - result.farmAepGwh) * 1000;
  if (perTurbine.length < 2) return [];
  if (wakeLossPct < 0.05) return ["The turbines hardly disturb each other: wakes take less than 0.1% of the energy."];
  const pct = (v: number) => `${v.toFixed(1)}%`;
  const ordered = [...perTurbine].sort((a, b) => b.wakeLossPct - a.wakeLossPct);
  const [worst, least] = [ordered[0], ordered[ordered.length - 1]];
  const main = mainDirection(aepByWd, (b) => b.lostGwh);
  const out = [`Wakes take ${pct(wakeLossPct)} of the energy, ${energyText(lost)} a year. Wind from around ${directionName(main.wdDeg)} causes ${Math.round(100 * main.share)}% of that.`];
  if (worst.wakeLossPct - least.wakeLossPct >= 0.5)
    out.push(`Turbine ${worst.id} loses the most, ${pct(worst.wakeLossPct)}, and turbine ${least.id} the least, ${pct(least.wakeLossPct)}.`);
  const [high, low] = [indexOfMax(loss), indexOfMin(loss)];
  if (loss[high] - loss[low] >= 1) out.push(`Wake loss changes with the season, from ${pct(loss[low])} in ${MONTHS[low]} to ${pct(loss[high])} in ${MONTHS[high]}.`);
  return out;
}
