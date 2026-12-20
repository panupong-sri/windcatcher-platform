/** Day and night at a few places, from backend/scripts/build_atlas.py. */
export type DailyPlace = {
  id: string;
  name: string;
  lat: number;
  lon: number;
  /** Energy of a V80 at 100 m by [month][hour of solar time], % of the place's average. */
  energy: number[][];
  /** Mean wind by hour, m/s. */
  ws10: number[];
  ws100: number[];
};
export type Daily = { years: [number, number]; powerKw: number[]; places: DailyPlace[] };

const DAYS = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
/** Night is the 12 hours from DUSK to DAWN, all year. */
export const DUSK = 18;
export const DAWN = 6;
/** Peaks are found over this many hours, so a single odd hour doesn't decide. */
const SPAN = 4;

/** Yearly mean energy of each hour. */
export function hourly(energy: number[][]): number[] {
  const year = DAYS.reduce((a, b) => a + b);
  return energy[0].map((_, h) => energy.reduce((s, month, m) => s + month[h] * DAYS[m], 0) / year);
}

/** Share of energy made at night, %. 50 means no difference. */
export function nightShare(energy: number[][]): number {
  const hours = hourly(energy);
  const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
  return (100 * sum(hours.filter((_, h) => h >= DUSK || h < DAWN))) / sum(hours);
}

/** First hour and mean of the best and worst SPAN hours in a row. */
export function peakHours(hours: number[]) {
  const spans = hours.map((_, start) => ({
    start,
    mean: Array.from({ length: SPAN }, (_, i) => hours[(start + i) % 24]).reduce((a, b) => a + b, 0) / SPAN,
  }));
  return {
    best: spans.reduce((a, b) => (b.mean > a.mean ? b : a)),
    worst: spans.reduce((a, b) => (b.mean < a.mean ? b : a)),
  };
}

export const hourName = (h: number) => `${String(((h % 24) + 24) % 24).padStart(2, "0")}:00`;
export const spanName = (start: number) => `${hourName(start)} to ${hourName(start + SPAN)}`;

export function dailyInsight({ name, energy, ws10, ws100 }: DailyPlace): string {
  const { best, worst } = peakHours(hourly(energy));
  const night = Math.round(nightShare(energy));
  if (best.mean < worst.mean * 1.1) {
    return `${name}: day and night are almost the same. Night brings ${night}% of the energy, and no part of the day stands out.`;
  }
  const even = Math.abs(night - 50) <= 2 ? ", so day and night as a whole are nearly equal" : "";
  const low = peakHours(ws10).best.start;
  const high = peakHours(ws100).best.start;
  const apart = Math.min((low - high + 24) % 24, (high - low + 24) % 24);
  const heights =
    apart >= SPAN
      ? `Near the ground the wind is strongest from ${spanName(low)}, but at 100 m from ${spanName(high)}.`
      : "The wind near the ground and at 100 m is strongest at about the same time.";
  return `${name}: night brings ${night}% of the energy${even}. The best hours, ${spanName(best.start)}, make ${(best.mean / worst.mean).toFixed(1)} times as much as the weakest, ${spanName(worst.start)}. ${heights}`;
}
