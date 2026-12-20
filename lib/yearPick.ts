/** The day that every plot of the year points at. It has its own store because
 * turning the clock changes it many times a second: the main store would save
 * to the browser and redraw the 3D view each time. */
import { create } from "zustand";
import { dateOf } from "./siteInsight";
import type { SiteDetails, WindYear } from "./types";

type YearPick = {
  /** Position in the list of years; null means the last. */
  year: number | null;
  /** Day of the year from 0; null means the middle of the windiest month. */
  day: number | null;
  set: (pick: Partial<Pick<YearPick, "year" | "day">>) => void;
};

export const useYearPick = create<YearPick>()((set) => ({ year: null, day: null, set: (pick) => set(pick) }));

export const daysIn = (year: number) => Math.round((Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86_400_000);
export const monthOfDay = (year: number, day: number) => dateOf(year, day).getUTCMonth();
export const firstDay = (year: number, month: number) => Math.round((Date.UTC(year, month, 1) - Date.UTC(year, 0, 1)) / 86_400_000);
/** The 15th. */
export const midMonth = (year: number, month: number) => firstDay(year, month) + 14;

export const mean = (values: (number | null)[]) => {
  const known = values.filter((v) => v !== null);
  return known.length ? known.reduce((a, b) => a + b, 0) / known.length : 0;
};

/** Average wind speed of each month over all years. */
export const monthSpeeds = (wind: WindYear) => wind.hourWs.map(mean);

/** Average over `window` days round each one. December runs on into January. */
export function smoothDays(days: (number | null)[], window: number): number[] {
  const half = Math.floor(window / 2);
  return days.map((_, d) => mean(Array.from({ length: 2 * half + 1 }, (_, i) => days[(d + i - half + days.length) % days.length])));
}

/** The picked year, day and month, with moves between them. */
export function usePicked({ years, wind }: Pick<SiteDetails, "years" | "wind">) {
  const pick = useYearPick();
  const index = Math.min(pick.year ?? years.length - 1, years.length - 1);
  const year = years[index];
  const speeds = monthSpeeds(wind);
  const day = Math.min(pick.day ?? midMonth(year, speeds.indexOf(Math.max(...speeds))), daysIn(year) - 1);
  const month = monthOfDay(year, day);
  const n = daysIn(year);
  return {
    index,
    year,
    day,
    month,
    setYear: (i: number) => pick.set({ year: i, day: Math.min(day, daysIn(years[i]) - 1) }),
    setDay: (d: number) => pick.set({ day: ((d % n) + n) % n }),
    setMonth: (m: number) => pick.set({ day: midMonth(year, (m + 12) % 12) }),
  };
}
export type Picked = ReturnType<typeof usePicked>;
