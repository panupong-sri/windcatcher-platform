"use client";

import { DELIVERED, INK } from "@/lib/atlas/color";
import { pct } from "@/lib/atlas/layoutInsights";
import { useWidth } from "../ui";
import { lossAxis } from "./TurnCurve";

const M = { top: 16, right: 24, bottom: 58, left: 40 };

export function SpacingChart({
  rows, density, spacing, onSpacing,
}: {
  rows: { spacing: number; best: number; worst: number; now: number }[];
  density: (spacing: number) => number;
  spacing: number;
  onSpacing: (s: number) => void;
}) {
  const [ref, width] = useWidth();
  // As tall as the panel beside it on wide screens.
  const H = width > 520 ? 430 : 280;
  const ticks = lossAxis(Math.max(...rows.map((r) => r.worst)));
  const top = ticks[ticks.length - 1];
  const step = (width - M.left - M.right) / (rows.length - 1);
  const x = (i: number) => M.left + i * step;
  const y = (v: number) => H - M.bottom - (v / top) * (H - M.top - M.bottom);
  const path = (key: "best" | "worst" | "now") => rows.map((r, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(r[key]).toFixed(1)}`).join("");
  const band = `${path("worst")}${rows.map((_, i) => rows.length - 1 - i).map((i) => `L${x(i).toFixed(1)} ${y(rows[i].best).toFixed(1)}`).join("")}Z`;
  const at = rows.findIndex((r) => r.spacing === spacing);

  return (
    <div ref={ref}>
      <svg width={width} height={H} className="block" role="group" aria-label="Wake loss by turbine spacing">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} stroke={t ? INK.grid : INK.axis} />
            <text x={M.left - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill={INK.muted}>
              {t}%
            </text>
          </g>
        ))}
        <path d={band} fill={DELIVERED} opacity="0.18" />
        <path d={path("now")} fill="none" stroke={DELIVERED} strokeWidth="2" strokeLinejoin="round" />
        {rows.map((r, i) => (
          <g key={r.spacing} className="group cursor-pointer" onClick={() => onSpacing(r.spacing)}>
            <title>{`${r.spacing} diameters: ${pct(r.now)} now, ${pct(r.best)} to ${pct(r.worst)}`}</title>
            <rect x={x(i) - step / 2} y={0} width={step} height={H} fill="transparent" />
            <circle cx={x(i)} cy={y(r.now)} r={i === at ? 6 : 4} fill={i === at ? INK.strong : DELIVERED} stroke={INK.surface} strokeWidth="2" className="group-hover:stroke-haze-300" />
            <text x={x(i)} y={H - M.bottom + 17} textAnchor="middle" fontSize="12" fill={i === at ? INK.strong : INK.text}>
              {r.spacing}D
            </text>
            <text x={x(i)} y={H - M.bottom + 33} textAnchor="middle" fontSize="11" fill={INK.muted}>
              {density(r.spacing).toFixed(density(r.spacing) < 10 ? 1 : 0)}
            </text>
          </g>
        ))}
        <text x={(M.left + width - M.right) / 2} y={H - 6} textAnchor="middle" fontSize="11" fill={INK.muted}>
          Spacing in rotor diameters, and MW per km²
        </text>
        <text x={x(at) + (at > 3 ? -10 : 10)} y={y(rows[at].now) - 10} textAnchor={at > 3 ? "end" : "start"} fontSize="12" fill={INK.strong} stroke={INK.surface} strokeWidth="3" paintOrder="stroke">
          {pct(rows[at].now)}
        </text>
      </svg>
    </div>
  );
}
