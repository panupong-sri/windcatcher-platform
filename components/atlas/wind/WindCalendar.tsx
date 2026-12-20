"use client";

import { useDeferredValue, useMemo } from "react";
import { useLabStore } from "@/lib/atlas/store";
import { loadHours, useNearby } from "@/lib/atlas/useWorld";
import type { Turbine } from "@/lib/atlas/wind";
import { dailyMeans, labOutput, monthCurves, type Hours } from "@/lib/atlas/windYear";
import { MonthRidge } from "./MonthRidge";
import { YearClock } from "./YearClock";

type Props = { ws: number[]; turbine: Turbine };

/** When the year's energy comes: by month and hour, and day by day. */
export function WindCalendar(props: Props) {
  const [ref, hours, failed] = useNearby(loadHours);
  return (
    <div ref={ref} className="mt-4">
      {hours ? (
        <Charts {...props} hours={hours} />
      ) : (
        <p role={failed ? "alert" : undefined} className="border border-night-700 bg-night-900 py-40 text-center text-sm text-haze-400">
          {failed ? "The hourly wind didn't load. Check your connection and reload the page." : "Loading hourly wind…"}
        </p>
      )}
    </div>
  );
}

function Charts({ ws, turbine, hours }: Props & { hours: Hours }) {
  const id = useLabStore((s) => s.site);
  const calendar = useLabStore((s) => s.calendar);
  // Redrawing may trail the sliders, so they stay smooth.
  const wind = useDeferredValue(useLabStore((s) => s.wind));
  const hub = useDeferredValue(useLabStore((s) => s.hub));
  const site = hours.sites.find((s) => s.id === id) ?? hours.sites[0];
  const output = useMemo(() => labOutput(site, wind, hub, ws, turbine), [site, wind, hub, ws, turbine]);
  const curves = useMemo(() => monthCurves(output), [output]);
  const days = useMemo(() => dailyMeans(output, calendar), [output, calendar]);
  const source = `Timing from ${site.name.split(",")[0]}, strength from the sliders above.`;
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <MonthRidge curves={curves} source={source} years={hours.years} />
      <YearClock days={days} source={source} years={hours.years} />
    </div>
  );
}
