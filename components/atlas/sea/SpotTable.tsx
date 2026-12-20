import { DELIVERED, INK } from "@/lib/atlas/color";
import { LAYERS } from "@/lib/atlas/maps";
import type { Spot } from "@/lib/atlas/sea";

const MEASURES: { name: string; value: (s: Spot) => number; show: (v: number) => string; low?: boolean }[] = [
  { name: "Average wind", value: (s) => s.ws, show: LAYERS.ws.format },
  { name: "Capacity factor", value: (s) => s.cf, show: LAYERS.cf.format },
  { name: "Build cost", value: (s) => s.capex, show: (v) => `$${v.toLocaleString("en-US")}/kW`, low: true },
  { name: "Cost of each kWh", value: (s) => s.cents, show: (v) => `${v.toFixed(1)}¢`, low: true },
];

/** Three places on the same four measures. The best of each is in colour. */
export function SpotTable({ spots }: { spots: Spot[] }) {
  return (
    <ul className="grid grid-cols-1 gap-x-10 gap-y-8 md:grid-cols-3">
      {spots.map((s) => (
        <li key={s.id} className="min-w-0">
          <h4 className="text-[15px] font-semibold text-haze-100">{s.name}</h4>
          <p className="mt-0.5 text-xs text-haze-400">{s.where}</p>
          <dl className="mt-4 space-y-3.5">
            {MEASURES.map(({ name, value, show, low }) => {
              const all = spots.map(value);
              const v = value(s);
              const best = v === (low ? Math.min(...all) : Math.max(...all));
              return (
                <div key={name}>
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="text-xs text-haze-300">{name}</dt>
                    <dd className={`font-mono text-sm text-haze-100 ${best ? "font-semibold" : ""}`}>{show(v)}</dd>
                  </div>
                  <div aria-hidden className="mt-1.5 h-2 bg-night-800">
                    <div className="h-full" style={{ width: `${(v / Math.max(...all)) * 100}%`, background: best ? DELIVERED : INK.muted }} />
                  </div>
                </div>
              );
            })}
          </dl>
        </li>
      ))}
    </ul>
  );
}
