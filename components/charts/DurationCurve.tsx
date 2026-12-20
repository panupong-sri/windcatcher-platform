"use client";

import { useState } from "react";
import { useWidth } from "@/components/atlas/ui";
import { hoverEnd } from "@/lib/pointer";
import type { Duration } from "@/lib/types";
import { ChartCard, INK, Readout, ticksTo } from "./chartKit";

const M = { top: 8, right: 8, bottom: 34, left: 44 };
const YEAR = 8760;
const hoursText = (h: number) => `${Math.round(h).toLocaleString("en")} h`;

/** Hours of a year sorted from the most power to the least. */
export function DurationCurve({ duration, ratedKw }: { duration: Duration; ratedKw: number }) {
  const [ref, width] = useWidth(480);
  const [at, setAt] = useState<number | null>(null);
  const { powerKw, calmHours, stormHours, partHours, fullHours } = duration;
  const H = width > 440 ? 270 : 168;
  const last = powerKw.length - 1;
  const ticks = ticksTo(ratedKw);
  const iw = width - M.left - M.right;
  const x = (i: number) => M.left + (i / last) * iw;
  const y = (v: number) => M.top + (1 - v / ticks[ticks.length - 1]) * H;
  const line = `M${powerKw.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("L")}`;
  const parts = [
    { name: "Full power", hours: fullHours, color: INK.power },
    { name: "Part load", hours: partHours, color: "#5fd0c6" },
    { name: "Stopped", hours: calmHours + stormHours, color: INK.axis },
  ];
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    setAt(Math.min(last, Math.max(0, Math.round(((px - M.left) / iw) * last))));
  };

  return (
    <ChartCard title="How hard the turbine works" hint="All hours of a year, sorted from the most power to the least.">
      <div ref={ref}>
        <svg
          width={width}
          height={M.top + H + M.bottom}
          className="block"
          role="img"
          aria-label={parts.map((p) => `${p.name} ${hoursText(p.hours)} a year`).join(", ")}
          {...hoverEnd(() => setAt(null), false)}
          onPointerMove={move}
          onPointerDown={move}
        >
          <rect width={width} height={M.top + H + M.bottom} fill="transparent" />
          {ticks.map((t) => (
            <g key={t}>
              <line x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} stroke={t ? INK.grid : INK.axis} />
              <text x={M.left - 6} y={y(t)} textAnchor="end" dominantBaseline="central" fontSize={10} fill={INK.text}>
                {t.toLocaleString("en")}
              </text>
            </g>
          ))}
          {[0, 2000, 4000, 6000, 8000].map((h) => (
            <text key={h} x={x((h / YEAR) * last)} y={M.top + H + 14} textAnchor="middle" fontSize={10} fill={INK.text}>
              {h.toLocaleString("en")}
            </text>
          ))}
          <text x={M.left + iw / 2} y={M.top + H + 29} textAnchor="middle" fontSize={10} fill={INK.text}>
            Hours a year (power in kW)
          </text>
          <path d={`${line}L${x(last)},${y(0)}L${x(0)},${y(0)}Z`} fill={INK.power} fillOpacity={0.12} />
          <path d={line} fill="none" stroke={INK.power} strokeWidth={2} strokeLinejoin="round" />
          {at !== null && (
            <g pointerEvents="none">
              <line x1={x(at)} x2={x(at)} y1={M.top} y2={y(0)} stroke={INK.strong} />
              <circle cx={x(at)} cy={y(powerKw[at])} r={4} fill={INK.power} stroke="#fff" strokeWidth={2} />
            </g>
          )}
        </svg>
      </div>
      <div className="mt-3 flex h-2 gap-0.5" aria-hidden>
        {parts.map((p) => p.hours > 0 && <span key={p.name} className="first:rounded-l-full last:rounded-r-full" style={{ flexGrow: p.hours, backgroundColor: p.color }} />)}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-600">
        {parts.map((p) => (
          <li key={p.name} className="flex items-center gap-1.5">
            <span className="size-2" style={{ backgroundColor: p.color }} />
            {p.name} <span className="font-mono text-ink-900">{hoursText(p.hours)}</span>
          </li>
        ))}
      </ul>
      <Readout>
        {at !== null
          ? `At least ${powerKw[at].toLocaleString("en", { maximumFractionDigits: 0 })} kW for ${hoursText((at / last) * YEAR)} a year.`
          : stormHours > 0
            ? `Stopped hours: ${hoursText(calmHours)} with too little wind, ${hoursText(stormHours)} with too much.`
            : "In these years it stopped only for too little wind, never for too much."}
      </Readout>
    </ChartCard>
  );
}
