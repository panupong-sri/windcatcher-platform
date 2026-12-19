"use client";

import { useMemo, useRef } from "react";
import { DELIVERED, INK } from "@/lib/atlas/color";
import { pct } from "@/lib/atlas/layoutInsights";
import { capacityFactor, specificPower, type Turbine } from "@/lib/atlas/wind";
import { useWidth } from "../ui";

const H = 260;
const M = { top: 14, right: 14, bottom: 38, left: 40 };
const FROM = 3;
const TO = 13;
const STEPS = Array.from({ length: 41 }, (_, i) => FROM + i * 0.25);
/** Each turbine keeps its line style, whichever one is chosen. */
const DASH = ["7 4", "2 4", "10 3 2 3", "1 3 6 3"];

export function SpeedChart({
  ws, turbines, turbine, k, mean, onMean,
}: {
  ws: number[];
  turbines: Turbine[];
  turbine: Turbine;
  k: number;
  mean: number;
  onMean: (m: number) => void;
}) {
  const [ref, width] = useWidth();
  const start = useRef(0);
  const curves = useMemo(() => turbines.map((t) => ({ turbine: t, cf: STEPS.map((m) => capacityFactor(ws, t, m, k)) })), [ws, turbines, k]);
  const x = (m: number) => M.left + ((m - FROM) / (TO - FROM)) * (width - M.left - M.right);
  const y = (cf: number) => H - M.bottom - (cf / 80) * (H - M.top - M.bottom);
  const line = (cf: number[]) => cf.map((v, i) => `${i ? "L" : "M"}${x(STEPS[i]).toFixed(1)} ${y(v).toFixed(1)}`).join("");
  const speed = (e: React.MouseEvent<SVGSVGElement>) =>
    FROM + ((e.clientX - e.currentTarget.getBoundingClientRect().left - M.left) / (width - M.left - M.right)) * (TO - FROM);
  const others = curves.filter((c) => c.turbine.id !== turbine.id);
  const dash = (t: Turbine) => DASH[turbines.indexOf(t) % DASH.length];
  const now = (t: Turbine) => capacityFactor(ws, t, mean, k);

  return (
    <div ref={ref}>
      <svg
        width={width}
        height={H}
        role="img"
        aria-label={`Capacity factor by average wind speed, ${pct(now(turbine))} at ${mean.toFixed(1)} m/s`}
        className="block cursor-ew-resize touch-pan-y"
        onPointerDown={(e) => {
          start.current = e.clientX;
          if (e.pointerType !== "touch") e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          // A finger has to move sideways first, so scrolling past changes nothing.
          if (e.buttons && (e.pointerType !== "touch" || Math.abs(e.clientX - start.current) > 8)) onMean(speed(e));
        }}
        onClick={(e) => onMean(speed(e))}
      >
        {[0, 20, 40, 60, 80].map((t) => (
          <g key={t}>
            <line x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} stroke={t ? INK.grid : INK.axis} />
            <text x={M.left - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill={INK.muted}>
              {t}%
            </text>
          </g>
        ))}
        {[4, 6, 8, 10, 12].map((m) => (
          <text key={m} x={x(m)} y={H - M.bottom + 16} textAnchor="middle" fontSize="11" fill={INK.muted}>
            {m}
          </text>
        ))}
        <text x={(M.left + width) / 2} y={H - 4} textAnchor="middle" fontSize="11" fill={INK.muted}>
          Average wind at the hub, m/s
        </text>
        {others.map((c) => (
          <path key={c.turbine.id} d={line(c.cf)} fill="none" stroke={INK.muted} strokeWidth="1.5" strokeDasharray={dash(c.turbine)} />
        ))}
        <path d={line(curves.find((c) => c.turbine.id === turbine.id)!.cf)} fill="none" stroke={DELIVERED} strokeWidth="2.5" />
        <line x1={x(mean)} x2={x(mean)} y1={M.top} y2={H - M.bottom} stroke={INK.strong} strokeWidth="1.5" />
        <circle cx={x(mean)} cy={y(now(turbine))} r="6" fill={INK.strong} stroke={INK.surface} strokeWidth="2" />
      </svg>
      <ul className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 text-xs text-haze-400 sm:grid-cols-2">
        {[turbine, ...others.map((c) => c.turbine)].map((t, i) => (
          <li key={t.id} className="flex items-center gap-2">
            <svg width="24" height="6" aria-hidden className="shrink-0">
              <line x1="0" x2="24" y1="3" y2="3" stroke={i ? INK.muted : DELIVERED} strokeWidth={i ? 1.5 : 2.5} strokeDasharray={i ? dash(t) : undefined} />
            </svg>
            <span className={i ? "" : "text-haze-100"}>
              {t.name}, {specificPower(t).toFixed(0)} W/m²
            </span>
            <span className="ml-auto font-mono text-haze-100">{pct(now(t))}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
