"use client";

import { DELIVERED, HOME, INK } from "@/lib/atlas/color";
import type { Costs } from "@/lib/atlas/lcoe";
import { delivered } from "@/lib/atlas/maps";
import type { Farms } from "@/lib/atlas/thailand";
import { nationOutput, realityInsight } from "@/lib/atlas/thailandInsights";
import { Legend, Panel, useWidth } from "../ui";

const MAX = 40;

/** Reported output of real wind farms beside what the map's wind gives. */
export function RealityChart({ farms, costs }: { farms: Farms; costs: Costs }) {
  const [ref, width] = useWidth();
  const { nation } = farms;
  const rows = [
    ...farms.farms.filter((f) => f.real && f.cf !== null).map((f) => ({ name: f.name, note: f.real!.years.map(([y]) => y).join(", "), real: f.real!.years.map(([, v]) => v), model: delivered(f.cf!, costs) })),
    { name: "All Thai wind farms", note: `${nation.year}`, real: [nationOutput(nation)], model: delivered(nation.cf, costs) },
  ];
  // Level with the ranking beside it on wide screens.
  const ROW = width > 560 ? 80 : 58;
  const x = (v: number) => 8 + (Math.min(v, MAX) / MAX) * (width - 24);
  const height = rows.length * ROW + 20;
  return (
    <Panel
      title="Does the map match real wind farms?"
      hint="Capacity factor. The model uses each farm's own turbine size, hub height and position, and the losses set in the World chapter. Nothing was adjusted to fit."
      insight={realityInsight(farms, costs)}
    >
      <Legend items={[{ id: "real", name: "Reported output", color: HOME }, { id: "model", name: "Model", color: DELIVERED }]} />
      <div ref={ref} className="mt-3">
        <svg width={width} height={height} role="img" aria-label={rows.map((r) => `${r.name}: reported ${r.real.map((v) => v.toFixed(0)).join(", ")}%, model ${r.model.toFixed(0)}%`).join(". ")} className="block">
          {[0, 10, 20, 30, 40].map((v) => (
            <g key={v}>
              <line x1={x(v)} x2={x(v)} y1={0} y2={height - 18} stroke={INK.grid} />
              <text x={x(v)} y={height - 4} textAnchor={v === 0 ? "start" : v === MAX ? "end" : "middle"} fontSize={10} fill={INK.muted} className="font-mono">
                {v}%
              </text>
            </g>
          ))}
          {rows.map((r, i) => {
            const y = i * ROW + (ROW > 58 ? 46 : 38);
            const real = r.real.map(x);
            return (
              <g key={r.name}>
                <text x={8} y={i * ROW + 16} fontSize={12} fill={INK.strong} stroke={INK.surface} strokeWidth={4} paintOrder="stroke">
                  {r.name} <tspan fontSize={11} fill={INK.muted}>{width > 380 || r.note.length < 24 ? r.note : ""}</tspan>
                </text>
                <line x1={Math.min(...real)} x2={Math.max(...real)} y1={y} y2={y} stroke={HOME} strokeWidth={2} />
                {real.map((v, j) => (
                  <circle key={j} cx={v} cy={y} r={5} fill={HOME} stroke={INK.surface} strokeWidth={2}>
                    <title>{`Reported: ${r.real[j].toFixed(1)}%`}</title>
                  </circle>
                ))}
                <rect x={x(r.model) - 5} y={y - 5} width={10} height={10} transform={`rotate(45 ${x(r.model)} ${y})`} fill={DELIVERED} stroke={INK.surface} strokeWidth={2}>
                  <title>{`Model: ${r.model.toFixed(1)}%`}</title>
                </rect>
              </g>
            );
          })}
        </svg>
      </div>
    </Panel>
  );
}
