"use client";

import { X } from "lucide-react";
import { costFactor } from "@/lib/atlas/lcoe";
import { CLASS_III, delivered, latitude, LAYERS, lcoeAt, longitude, seasonality, type Grid } from "@/lib/atlas/maps";
import { useLabStore, useMapStore } from "@/lib/atlas/store";
import { TextButton } from "../ui";
import { SPEED } from "../wind/WindChapter";
import { MONTHS } from "./LatitudeCharts";

export const coordinates = (lat: number, lon: number) =>
  `${Math.abs(lat).toFixed(1)}°${lat < 0 ? "S" : "N"} ${Math.abs(lon).toFixed(1)}°${lon < 0 ? "W" : "E"}`;

/** Every value for one clicked map cell. */
export function CellCard({ world, cell, name, size, extra, onClose }: { world: Grid; cell: number; name: string; size: string; extra: number | undefined; onClose: () => void }) {
  const { costs, land } = useMapStore();
  const setWind = useLabStore((s) => s.setWind);
  const { cells } = world;
  const months = cells.months.map((m) => m[cell]);
  const most = Math.max(...months);
  const speed = { typical: cells.ws[cell], top: cells.wsTop[cell] };
  const cents = (cf: number, points: number) => LAYERS.lcoe.format(lcoeAt(costFactor(costs, points), delivered(cf, costs)));
  const row = (label: string, show: (land: "typical" | "top") => string) => ({ label, values: [show("typical"), show("top")] });
  const rows = [
    row("Wind at 100 m", (l) => LAYERS.ws.format(speed[l])),
    row("Capacity factor, V80", (l) => LAYERS.cf.format(delivered(cells.cf.V80[l][cell], costs))),
    row("Capacity factor, low-wind", (l) => LAYERS.cf.format(delivered(cells.cf.LOWWIND[l][cell], costs))),
    row("LCOE, V80, same financing", (l) => cents(cells.cf.V80[l][cell], 0)),
    row(`LCOE, V80, country financing${extra === undefined ? "" : ` (+${extra.toFixed(1)} points)`}`, (l) => (extra === undefined ? "no data" : cents(cells.cf.V80[l][cell], extra))),
  ];
  const warnings = [
    cells.rugged[cell] && "Much of this land is steep. The wind model is least reliable here.",
    speed[land] > CLASS_III && `Above ${CLASS_III} m/s a low-wind turbine is usually not allowed. A stronger machine would be used.`,
  ].filter(Boolean);

  return (
    <section aria-label={`Details for ${name}`} className="border border-wind-500/60 bg-night-900 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-[15px] font-semibold text-haze-100">{name}</h3>
          <p className="font-mono text-xs text-haze-400">{coordinates(latitude(world, cell), longitude(world, cell))}, a cell about {size}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close details" className="p-1 text-haze-400 hover:text-haze-100 pointer-coarse:p-2.5">
          <X className="size-4" />
        </button>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <table className="w-full text-left text-xs">
          <thead className="text-haze-400">
            <tr>
              <th className="pb-1.5 font-normal" />
              <th className="pb-1.5 text-right font-normal">Typical land</th>
              <th className="pb-1.5 pl-3 text-right font-normal">Windiest 10%</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-t border-night-700/60">
                <th className="py-1.5 pr-3 font-normal text-haze-300">{r.label}</th>
                <td className="py-1.5 text-right font-mono whitespace-nowrap text-haze-100">{r.values[0]}</td>
                <td className="py-1.5 pl-3 text-right font-mono whitespace-nowrap text-haze-100">{r.values[1]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div>
          <div className="text-xs text-haze-400">Energy by month. The best month makes {LAYERS.season.format(seasonality(months))} the worst.</div>
          <div className="mt-2 flex h-24 items-end gap-[3px]" role="img" aria-label={months.map((v, m) => `${MONTHS[m]} ${v}% of an average month`).join(", ")}>
            {months.map((v, m) => (
              <div key={m} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${MONTHS[m]}: ${v}% of an average month`}>
                <div className="w-full rounded-t-[2px] bg-wind-500" style={{ height: `${(v / most) * 78}%` }} />
                <span className="text-[10px] leading-none text-haze-400">{MONTHS[m][0]}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      {warnings.length > 0 && <p className="mt-4 text-xs leading-relaxed text-haze-300">{warnings.join(" ")}</p>}
      <div className="mt-4">
        <TextButton
          onClick={() => {
            setWind({ mean: Math.min(SPEED.max, Math.max(SPEED.min, speed[land])) });
            document.getElementById("wind-lab")?.scrollIntoView({ behavior: "smooth" });
          }}
        >
          Try {speed[land].toFixed(1)} m/s in the Wind lab
        </TextButton>
      </div>
    </section>
  );
}
