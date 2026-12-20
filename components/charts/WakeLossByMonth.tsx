"use client";

import { useState } from "react";
import { useWidth } from "@/components/atlas/ui";
import { hoverEnd } from "@/lib/pointer";
import { MONTHS } from "@/lib/siteInsight";
import { ChartCard, INK, LOST, Readout, ticksTo } from "./chartKit";

const H = 230;
const M = { top: 18, right: 4, bottom: 20, left: 36 };

/** Share of each month's energy that wakes take. */
export function WakeLossByMonth({ lossPct, name, month, onMonth }: { lossPct: number[]; name: string; month: number; onMonth: (m: number) => void }) {
  const [ref, width] = useWidth(480);
  const [at, setAt] = useState<number | null>(null);
  const ticks = ticksTo(Math.max(...lossPct, 1));
  const y = (v: number) => M.top + (1 - v / ticks[ticks.length - 1]) * H;
  const slot = (width - M.left - M.right) / 12;
  const bar = Math.min(24, slot * 0.62);
  const m = at ?? month;
  const [high, low] = [lossPct.indexOf(Math.max(...lossPct)), lossPct.indexOf(Math.min(...lossPct))];

  return (
    <ChartCard title={`Wake loss by month: ${name}`} hint="Energy lost to wakes. It changes because the wind's direction and speed change with the season.">
      <div ref={ref}>
        <svg width={width} height={M.top + H + M.bottom} className="block" role="img" aria-label={lossPct.map((v, i) => `${MONTHS[i]} ${v.toFixed(1)}%`).join(", ")} {...hoverEnd(() => setAt(null))}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} stroke={t ? INK.grid : INK.axis} />
              <text x={M.left - 6} y={y(t)} dy="0.32em" textAnchor="end" fontSize={10} fill={INK.text}>
                {`${t}%`}
              </text>
            </g>
          ))}
          {lossPct.map((v, i) => {
            const x = M.left + (i + 0.5) * slot;
            const h = y(0) - y(v);
            const r = Math.min(4, h);
            return (
              <g key={i} className="cursor-pointer" onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)} onClick={() => onMonth(i)}>
                <rect x={x - slot / 2} y={M.top} width={slot} height={H + M.bottom} fill={i === month ? "#fdf0dc" : at === i ? INK.grid : "transparent"} />
                <path d={`M${x - bar / 2},${y(0)}v${-(h - r)}q0,${-r} ${r},${-r}h${bar - 2 * r}q${r},0 ${r},${r}v${h - r}Z`} fill={LOST} />
                {(i === high || i === low || i === m) && (
                  <text x={x} y={y(v) - 6} textAnchor="middle" fontSize={10} fontWeight={i === m ? 700 : 400} fill={INK.strong}>
                    {v.toFixed(1)}
                  </text>
                )}
                <text x={x} y={M.top + H + 14} textAnchor="middle" fontSize={10} fontWeight={i === month ? 700 : 400} fill={i === month ? INK.strong : INK.text}>
                  {slot < 28 ? MONTHS[i][0] : MONTHS[i].slice(0, 3)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <Readout>{`${MONTHS[m]}: ${lossPct[m].toFixed(1)}%. Highest in ${MONTHS[high]}, ${lossPct[high].toFixed(1)}%, and lowest in ${MONTHS[low]}, ${lossPct[low].toFixed(1)}%.`}</Readout>
    </ChartCard>
  );
}
