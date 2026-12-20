"use client";

import { latitude, longitude } from "@/lib/atlas/maps";
import type { Farms, Region, Thailand } from "@/lib/atlas/thailand";
import { cn } from "@/lib/utils";

/** The zoom regions as a list. Its rows stretch, so the column ends level with the map beside it. */
export function RegionPicker({ data, farms, region, onRegion }: { data: Thailand; farms: Farms; region: Region; onRegion: (r: Region) => void }) {
  const { zoom, cells } = data;
  return (
    <section aria-labelledby="zoom-regions" className="flex min-w-0 flex-1 flex-col border border-night-700 bg-night-900">
      <h3 id="zoom-regions" className="px-4 pt-4 pb-3 text-[15px] font-semibold text-haze-100 sm:px-5">
        Zoom in on a windy region
      </h3>
      <div role="group" aria-label="Zoom region" className="flex flex-1 flex-col">
        {zoom.regions.map((r) => {
          const within = (lat: number, lon: number) => lat > r.south && lat < r.south + zoom.span && lon > r.west && lon < r.west + zoom.span;
          const turbines = farms.turbines.filter(([lat, lon]) => within(lat, lon)).length;
          const best = cells.wsTop.reduce((m, v, i) => (v > m && within(latitude(data, i), longitude(data, i)) ? v : m), 0);
          const on = r.id === region.id;
          return (
            <button
              key={r.id}
              type="button"
              aria-pressed={on}
              onClick={() => onRegion(r)}
              className={cn(
                "flex min-h-14 flex-1 flex-col justify-center border-t border-l-2 border-t-night-700 px-4 py-2 pl-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-wind-300 sm:px-5 sm:pl-[18px]",
                on ? "border-l-wind-500 bg-wind-500/10" : "border-l-transparent hover:bg-night-800",
              )}
            >
              <span className={cn("text-[13px]", on ? "font-semibold text-haze-100" : "text-haze-300")}>{r.name}</span>
              <span className="mt-0.5 text-xs text-haze-400">
                Up to {best.toFixed(1)} m/s · {turbines ? `${turbines} turbines` : "no turbines"}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
