"use client";

import { useState } from "react";
import { useWidth } from "@/components/atlas/ui";
import { hoverEnd } from "@/lib/pointer";
import { energyText, MONTHS, monthStats } from "@/lib/siteInsight";
import { ChartCard, INK, Readout, ticksTo } from "./chartKit";

const M = { top: 8, right: 4, bottom: 20, left: 44 };

/** Average month as a bar, with the lowest and highest year as a line on it. */
export function MonthlyEnergyChart({ monthlyMwh, years, month, onMonth }: { monthlyMwh: number[][]; years: number[]; month: number; onMonth: (m: number) => void }) {
  const [ref, width] = useWidth(480);
  const [at, setAt] = useState<number | null>(null);
  // Level with the hills beside it.
  const H = width > 440 ? 380 : 216;
  const stats = monthStats(monthlyMwh);
  // Small turbines read better in kWh.
  const kwh = Math.max(...stats.map((s) => s.high)) < 1;
  const k = kwh ? 1000 : 1;
  const ticks = ticksTo(Math.max(...stats.map((s) => s.high)) * k);
  const top = ticks[ticks.length - 1];
  const y = (v: number) => M.top + (1 - (v * k) / top) * H;
  const slot = (width - M.left - M.right) / 12;
  const bar = Math.min(24, slot * 0.62);
  const sums = monthlyMwh.map((row) => row.reduce((a, b) => a + b, 0));
  const totals = sums.map((v, i) => `${years[i]}: ${energyText(v, Math.max(...sums))}`).join(" · ");

  return (
    <ChartCard title="Energy by month" hint={`Bars: average of ${years[0]}–${years[years.length - 1]}. Lines: from the lowest to the highest of those years.`}>
      <div ref={ref}>
        <svg
          width={width}
          height={M.top + H + M.bottom}
          className="block"
          role="img"
          aria-label={stats.map((s, m) => `${MONTHS[m]} ${energyText(s.mean)}`).join(", ")}
          {...hoverEnd(() => setAt(null))}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={M.left} x2={width - M.right} y1={y(t / k)} y2={y(t / k)} stroke={t ? INK.grid : INK.axis} />
              <text x={M.left - 6} y={y(t / k)} textAnchor="end" dominantBaseline="central" fontSize={10} fill={INK.text}>
                {t.toLocaleString("en")}
              </text>
            </g>
          ))}
          {stats.map((s, m) => {
            const x = M.left + (m + 0.5) * slot;
            const h = y(0) - y(s.mean);
            const r = Math.min(4, h);
            return (
              <g key={m} onPointerEnter={() => setAt(m)} onPointerDown={() => setAt(m)} onClick={() => onMonth(m)} className="cursor-pointer">
                <rect x={x - slot / 2} y={M.top} width={slot} height={H + M.bottom} fill={m === month ? "#fdf0dc" : at === m ? INK.grid : "transparent"} />
                <path d={`M${x - bar / 2},${y(0)}v${-(h - r)}q0,${-r} ${r},${-r}h${bar - 2 * r}q${r},0 ${r},${r}v${h - r}Z`} fill={INK.wind} />
                <line x1={x} x2={x} y1={y(s.low)} y2={y(s.high)} stroke={INK.strong} strokeWidth={1.5} />
                {[s.low, s.high].map((v, i) => (
                  <line key={i} x1={x - 3.5} x2={x + 3.5} y1={y(v)} y2={y(v)} stroke={INK.strong} strokeWidth={1.5} />
                ))}
                <text x={x} y={M.top + H + 14} textAnchor="middle" fontSize={10} fontWeight={m === month ? 700 : 400} fill={m === month ? INK.strong : INK.text}>
                  {slot < 28 ? MONTHS[m][0] : MONTHS[m].slice(0, 3)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <div className="mt-2 font-mono text-[10px] text-ink-600">{kwh ? "kWh" : "MWh"} a month</div>
      <Readout>
        {at === null ? (
          `Whole years: ${totals}`
        ) : (
          <>
            {MONTHS[at]}: <strong className="text-ink-900">{energyText(stats[at].mean, stats[at].high)}</strong>
            {` (${monthlyMwh.map((row, i) => `${years[i]}: ${energyText(row[at], stats[at].high)}`).join(" · ")})`}
          </>
        )}
      </Readout>
    </ChartCard>
  );
}
