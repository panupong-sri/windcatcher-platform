/** When the energy of the Wind lab comes: real hours at a place, moved to the
 * wind on the sliders. */
import { atHeight, ratedKw, type Turbine, type Wind } from "./wind";

export type HoursFile = { years: number[]; step: number; places: { id: string; name: string; k: number; speeds: string }[] };
/** Wind at 100 m for every hour of all years in a row, solar time. */
export type HourlySite = { id: string; name: string; k: number; speeds: Float32Array };
export type Hours = { years: number[]; sites: HourlySite[] };

export const DAYS = 365;
const YEAR = DAYS * 24;
const LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
/** First day of each month, counted from 0. */
export const MONTH_START = LENGTHS.map((_, m) => LENGTHS.slice(0, m).reduce((a, b) => a + b, 0));
const NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** A day below this share of full power, %, counts as calm. */
export const CALM = 5;

export const monthOf = (day: number) => MONTH_START.findLastIndex((s) => s <= day);
export const dayLabel = (day: number) => `${day - MONTH_START[monthOf(day)] + 1} ${NAMES[monthOf(day)].slice(0, 3)}`;

export function unpackHours({ years, step, places }: HoursFile): Hours {
  return {
    years,
    sites: places.map(({ id, name, k, speeds }) => ({ id, name, k, speeds: Float32Array.from(atob(speeds), (c) => c.charCodeAt(0) * step) })),
  };
}

const mean = (v: ArrayLike<number>) => {
  let sum = 0;
  for (let i = 0; i < v.length; i++) sum += v[i];
  return sum / v.length;
};

/** The site's hours with the sliders' average and steadiness, at 100 m. A power
 * turns one Weibull distribution into another and keeps the order of hours. */
export function labSpeeds(site: HourlySite, wind: Wind): Float32Array {
  const shaped = site.speeds.map((v) => Math.pow(v, site.k / wind.k));
  const scale = wind.mean / mean(shaped);
  return shaped.map((v) => v * scale);
}

/** Output of every hour, % of full power, before losses. */
export function labOutput(site: HourlySite, wind: Wind, hub: number, ws: number[], turbine: Turbine): Float32Array {
  const height = atHeight(wind, hub) / wind.mean;
  const step = ws[1] - ws[0];
  const rated = ratedKw(turbine);
  return labSpeeds(site, wind).map((v) => {
    const at = (v * height) / step;
    const i = Math.floor(at);
    // Above the last speed the turbine stops.
    if (i >= ws.length - 1) return 0;
    return (100 * (turbine.powerKw[i] + (at - i) * (turbine.powerKw[i + 1] - turbine.powerKw[i]))) / rated;
  });
}

/** Average day of each month over all years: [month][hour]. */
export function monthCurves(output: Float32Array): number[][] {
  const sum = LENGTHS.map(() => Array<number>(24).fill(0));
  output.forEach((v, i) => (sum[monthOf(Math.floor((i % YEAR) / 24))][i % 24] += v));
  return sum.map((hours, m) => hours.map((s) => s / ((LENGTHS[m] * output.length) / YEAR)));
}

/** Average of each day in one of the years. */
export const dailyMeans = (output: Float32Array, year: number) =>
  Array.from({ length: DAYS }, (_, d) => mean(output.subarray(year * YEAR + d * 24, year * YEAR + (d + 1) * 24)));

/** Average over `window` days round each one. December runs on into January. */
export function smooth(days: number[], window: number): number[] {
  const half = Math.floor(window / 2);
  return days.map((_, d) => mean(Array.from({ length: 2 * half + 1 }, (_, i) => days[(d + i - half + days.length) % days.length])));
}

const pct = (v: number) => (v > 0 && v < 1 ? "under 1%" : `${v.toFixed(0)}%`);

export function ridgeInsight(curves: number[][]): string {
  const months = curves.map(mean);
  const best = months.indexOf(Math.max(...months));
  const low = months.indexOf(Math.min(...months));
  const text = `${NAMES[best]} is the strongest month at ${pct(months[best])} of full power and ${NAMES[low]} the weakest at ${pct(months[low])}.`;
  // Average gap between the best and worst hour of a month's day, against its mean.
  const swing = mean(curves.map((c, m) => (months[m] ? (Math.max(...c) - Math.min(...c)) / months[m] : 0)));
  if (swing < 0.25) return `${text} The hills are nearly flat: the hour of the day hardly matters here.`;
  return `${text} Within an average day, the best and worst hours are ${pct(swing * 100)} of the month's average apart.`;
}

export function clockInsight(days: number[], year: number): string {
  const calm = days.filter((v) => v < CALM).length;
  let run = 0;
  let longest = 0;
  for (const v of days) longest = Math.max(longest, (run = v < CALM ? run + 1 : 0));
  const top = [...days].sort((a, b) => b - a).slice(0, Math.round(DAYS / 10));
  const share = (100 * mean(top) * top.length) / (mean(days) * DAYS);
  const energy = `The windiest tenth of days made ${pct(share)} of the year's energy.`;
  if (!calm) return `In ${year} no day averaged below ${CALM}% of full power. ${energy}`;
  return `In ${year}, ${calm} ${calm === 1 ? "day" : "days"} averaged below ${CALM}% of full power, at most ${longest} in a row. ${energy}`;
}
