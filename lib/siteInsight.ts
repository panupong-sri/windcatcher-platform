/** The story of one turbine at one site, in plain sentences. */
import { DAWN, DUSK, peakHours, spanName } from "./atlas/daily";
import { CALM } from "./atlas/windYear";
import type { SiteDetails } from "./types";

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const DIRECTIONS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];

const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
const indexOfMax = (v: number[]) => v.indexOf(Math.max(...v));
const indexOfMin = (v: number[]) => v.indexOf(Math.min(...v));

/** 2,340 MWh, 23.4 MWh or 234 kWh, so small turbines don't all read 0. */
export function energyText(mwh: number): string {
  if (mwh > 0 && mwh < 1) return `${(mwh * 1000).toFixed(mwh < 0.01 ? 1 : 0)} kWh`;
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
export function calmDays({ daily, years }: Pick<SiteDetails, "daily" | "years">, ratedKw: number) {
  const days = daily.flatMap((y, i) => y.powerKw.map((kw, day) => ({ calm: kw !== null && kw < (CALM / 100) * ratedKw, year: years[i], day })));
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
  const months = monthStats(d.monthlyMwh).map((m) => m.mean);
  const total = sum(months);
  if (total <= 0) return ["The wind here is too weak for this turbine: it makes no energy in any month."];

  const best = indexOfMax(months);
  const low = indexOfMin(months);
  const out = [
    `${MONTHS[best]} is the strongest month with ${energyText(months[best])} in an average year, and ${MONTHS[low]} the weakest with ${energyText(months[low])}.`,
  ];

  const hours = Array.from({ length: 24 }, (_, h) => sum(d.monthHourMwh.map((m) => m[h])));
  const night = Math.round((100 * sum(hours.filter((_, h) => h >= DUSK || h < DAWN))) / sum(hours));
  const peak = peakHours(hours);
  out.push(
    peak.best.mean < peak.worst.mean * 1.1
      ? `The hour of the day hardly matters: night (${DUSK}:00 to 06:00) brings ${night}% of the energy.`
      : `The best hours are ${spanName(peak.best.start)} and the weakest ${spanName(peak.worst.start)}. Night (${DUSK}:00 to 06:00) brings ${night}% of the energy.`
  );

  const calm = calmDays(d, ratedKw);
  out.push(
    calm.longest.days === 0
      ? `No day averaged below ${CALM}% of full power.`
      : `About ${Math.max(1, Math.round(calm.perYear))} ${Math.round(calm.perYear) <= 1 ? "day" : "days"} a year average below ${CALM}% of full power. ` +
        (calm.longest.days === 1 ? "They never came two in a row." : `The longest run was ${calm.longest.days} days, from ${calm.longest.start}.`)
  );

  const top = d.comparison[0];
  const own = d.comparison.find((c) => c.chosen);
  if (own) {
    const cf = (c: { capacityFactorPct: number }) => `${c.capacityFactorPct.toFixed(1)}%`;
    out.push(
      own === top
        ? `No catalog turbine has a higher capacity factor here than the ${shortName(own.label)}, at ${cf(own)}.`
        : `The ${shortName(top.label)} has the highest capacity factor here, ${cf(top)}, against ${cf(own)} for the ${shortName(own.label)}.`
    );
  }
  return out;
}

/** The commonest direction in the strongest and the weakest month. */
export function directionInsight(d: SiteDetails): string {
  const months = monthStats(d.monthlyMwh).map((m) => m.mean);
  const say = (m: number) => {
    const s = indexOfMax(d.dirByMonthPct[m]);
    return `${DIRECTIONS[s]} in ${MONTHS[m]} (${d.dirByMonthPct[m][s].toFixed(0)}% of hours)`;
  };
  return `The most common wind direction is ${say(indexOfMax(months))}, the strongest month, and ${say(indexOfMin(months))}, the weakest.`;
}
