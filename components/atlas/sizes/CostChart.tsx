"use client";

import { DELIVERED, HOME, INK } from "@/lib/atlas/color";
import { DEFAULT_COSTS } from "@/lib/atlas/lcoe";
import type { Result } from "@/lib/atlas/sizes";
import { buildCost, costInsight, GERMANY, sizeEffect, STUDIED } from "@/lib/atlas/turbineCost";
import { ratedKw } from "@/lib/atlas/wind";
import { Legend, Panel, useWidth } from "../ui";

const M = { t: 14, r: 16, b: 40, l: 52 };
const H = 300;
const MW = 10.5;
const DOLLARS = [800, 1500];
const line = (mw: number) => DEFAULT_COSTS.capex * (1 + sizeEffect(mw));
/** Germany's smallest class sits on the line, so only the change with size is compared. */
const level = line((GERMANY[0].from + GERMANY[0].to) / 2) / GERMANY[0].euro;
const usd = (v: number) => `$${Math.round(v).toLocaleString("en-US")}`;

/** Two sources on how cost changes with size, and the prices the sliders start from. */
export function CostChart({ rows }: { rows: Result[] }) {
  const [ref, width] = useWidth();
  const iw = width - M.l - M.r;
  const ih = H - M.t - M.b;
  const x = (mw: number) => (mw / MW) * iw;
  const y = (v: number) => (1 - (v - DOLLARS[0]) / (DOLLARS[1] - DOLLARS[0])) * ih;
  const path = (from: number, to: number) =>
    Array.from({ length: 101 }, (_, i) => from + ((to - from) * i) / 100)
      .map((mw, i) => `${i ? "L" : "M"}${x(mw).toFixed(1)},${y(line(mw)).toFixed(1)}`)
      .join("");
  const dots = rows.map((r) => ({ id: r.id, name: r.turbine.name, mw: ratedKw(r.turbine) / 1000, cost: buildCost(r.turbine, r.hub) }));

  return (
    <Panel
      title="What a kW costs by turbine size"
      hint="Why the prices below differ. The line changes only the size, with a big rotor and the shortest tower that fits it. Dots are the prices we start with: our four turbines with their own rotors and the towers chosen above: a smaller rotor or shorter tower costs less. German prices are set level with the line at 4 to 5 MW."
      insight={costInsight()}
    >
      <div ref={ref}>
        <svg width={width} height={H} role="img" aria-label={`Estimated build cost per kW: ${dots.map((d) => `${d.name} ${usd(d.cost)}`).join(", ")}`} className="block">
          <g transform={`translate(${M.l},${M.t})`}>
            {[800, 1000, 1200, 1400].map((v) => (
              <g key={v}>
                <line x2={iw} y1={y(v)} y2={y(v)} stroke={INK.grid} />
                <text x={-8} y={y(v)} dy="0.32em" textAnchor="end" fontSize={11} fill={INK.muted} className="font-mono">
                  {usd(v)}
                </text>
              </g>
            ))}
            {[0, 2, 4, 6, 8, 10].map((v) => (
              <text key={v} x={x(v)} y={ih + 18} textAnchor="middle" fontSize={11} fill={INK.muted} className="font-mono">
                {v}
              </text>
            ))}
            <text x={iw / 2} y={ih + 35} textAnchor="middle" fontSize={11} fill={INK.muted}>
              Turbine size, MW
            </text>
            <path d={path(0.6, STUDIED[0])} fill="none" stroke={INK.text} strokeWidth="2" strokeDasharray="4 4" />
            <path d={path(...STUDIED)} fill="none" stroke={INK.text} strokeWidth="2" />
            {GERMANY.map((g) => (
              <line key={g.from} x1={x(g.from) + 2} x2={x(g.to) - 2} y1={y(g.euro * level)} y2={y(g.euro * level)} stroke={HOME} strokeWidth="4" />
            ))}
            {dots.map((d) => {
              const end = x(d.mw) > iw - 120;
              return (
                <g key={d.id}>
                  <circle cx={x(d.mw)} cy={y(d.cost)} r="5" fill={DELIVERED} stroke={INK.surface} strokeWidth="2" />
                  <text
                    x={x(d.mw) + (end ? -9 : 0)}
                    y={y(d.cost) + (end ? 0 : 18)}
                    dy="0.32em"
                    textAnchor={end ? "end" : "middle"}
                    fontSize={11}
                    fill={INK.strong}
                    stroke={INK.surface}
                    strokeWidth="3"
                    paintOrder="stroke"
                  >
                    {d.name.replace("Vestas ", "").replace(" 3.35 MW", "")}
                    {/* The sliders below give the costs where they don't fit here. */}
                    {width > 560 && ` ${usd(d.cost)}`}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
      </div>
      <div className="mt-3">
        <Legend
          items={[
            { id: "nrel", name: "NREL model, 150 MW farm", color: INK.text },
            { id: "germany", name: "German prices, 2025", color: HOME },
            { id: "ours", name: "Our estimates", color: DELIVERED },
          ]}
        />
      </div>
    </Panel>
  );
}
