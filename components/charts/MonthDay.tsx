"use client";

import { useState } from "react";
import { useWidth } from "@/components/atlas/ui";
import { hoverEnd } from "@/lib/pointer";
import { MONTHS } from "@/lib/siteInsight";
import type { WindYear } from "@/lib/types";
import { HAND, INK, Readout, ticksTo } from "./chartKit";

const H = 130;
const M = { top: 10, right: 8, bottom: 20, left: 30 };
const hour = (h: number) => `${String(h % 24).padStart(2, "0")}:00`;

/** An average day of one month, with the spread round it. */
export function MonthDay({ wind, month, cutInMs }: { wind: WindYear; month: number; cutInMs: number }) {
  const [ref, width] = useWidth(440);
  const [at, setAt] = useState<number | null>(null);
  const known = (row: (number | null)[]) => row.map((v) => v ?? 0);
  const [mean, low, high, year] = [wind.hourWs[month], wind.hourLowWs[month], wind.hourHighWs[month], wind.yearHourWs].map(known);
  const ticks = ticksTo(Math.max(...wind.hourHighWs.flat().map((v) => v ?? 0), cutInMs), 4);
  const iw = width - M.left - M.right;
  const x = (h: number) => M.left + ((h + 0.5) / 24) * iw;
  const y = (v: number) => M.top + (1 - v / ticks[ticks.length - 1]) * H;
  // Midnight joins the last hour to the first, so lines reach both edges.
  const points = (row: number[]) => {
    const edge = (row[0] + row[23]) / 2;
    return [[M.left, y(edge)], ...row.map((v, h) => [x(h), y(v)]), [M.left + iw, y(edge)]].map((p) => p.map((v) => v.toFixed(1)).join(","));
  };
  const move = (e: React.PointerEvent<SVGSVGElement>) =>
    setAt(Math.min(23, Math.max(0, Math.floor(((e.clientX - e.currentTarget.getBoundingClientRect().left - M.left) / iw) * 24))));
  const best = mean.indexOf(Math.max(...mean));
  const worst = mean.indexOf(Math.min(...mean));

  return (
    <div className="min-w-0">
      <p className="text-xs text-ink-600">Average day, m/s, in local solar time. The band holds 8 of every 10 hours.</p>
      <div ref={ref} className="mt-2">
        <svg width={width} height={M.top + H + M.bottom} className="block" role="img" aria-label={`Average day in ${MONTHS[month]}: strongest at ${hour(best)}, weakest at ${hour(worst)}.`} {...hoverEnd(() => setAt(null), false)} onPointerMove={move} onPointerDown={move}>
          <rect width={width} height={M.top + H + M.bottom} fill="transparent" />
          {ticks.map((t) => (
            <g key={t}>
              <line x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} stroke={t ? INK.grid : INK.axis} />
              <text x={M.left - 6} y={y(t)} dy="0.32em" textAnchor="end" fontSize={10} fill={INK.text}>
                {t}
              </text>
            </g>
          ))}
          <path d={`M${points(high).join("L")}L${points(low).reverse().join("L")}Z`} fill={INK.wind} fillOpacity={0.18} />
          <path d={`M${points(year).join("L")}`} fill="none" stroke={INK.strong} strokeWidth={1.2} strokeDasharray="3 3" />
          <path d={`M${points(mean).join("L")}`} fill="none" stroke={INK.power} strokeWidth={2} strokeLinejoin="round" />
          <line x1={M.left} x2={width - M.right} y1={y(cutInMs)} y2={y(cutInMs)} stroke={HAND} strokeWidth={1.2} />
          <text x={width - M.right - 4} y={y(cutInMs) + 12} textAnchor="end" fontSize={10} fill={INK.text} stroke="#fff" strokeWidth={3} paintOrder="stroke">
            {`Turbine starts, ${cutInMs} m/s`}
          </text>
          {at !== null && (
            <g pointerEvents="none">
              <line x1={x(at)} x2={x(at)} y1={M.top} y2={M.top + H} stroke={INK.strong} />
              <circle cx={x(at)} cy={y(mean[at])} r={4} fill={INK.power} stroke="#fff" strokeWidth={2} />
            </g>
          )}
          {[0, 6, 12, 18, 24].map((h) => (
            <text key={h} x={M.left + (h / 24) * iw} y={M.top + H + 14} textAnchor={h === 0 ? "start" : h === 24 ? "end" : "middle"} fontSize={10} fill={INK.text}>
              {`${String(h).padStart(2, "0")}:00`}
            </text>
          ))}
        </svg>
      </div>
      <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-600">
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="h-0.5 w-5" style={{ backgroundColor: INK.power }} />
          {MONTHS[month]}
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="w-5 border-t border-dashed border-ink-900" />
          Whole year
        </li>
      </ul>
      <Readout>
        {at === null
          ? `Strongest around ${hour(best)} (${mean[best].toFixed(1)} m/s), weakest around ${hour(worst)} (${mean[worst].toFixed(1)} m/s).`
          : `${hour(at)} to ${hour(at + 1)}: ${mean[at].toFixed(1)} m/s on average, usually ${low[at].toFixed(1)} to ${high[at].toFixed(1)}. Whole year: ${year[at].toFixed(1)} m/s.`}
      </Readout>
    </div>
  );
}
