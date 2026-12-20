"use client";

import { useMemo } from "react";
import { css, glow, INK } from "@/lib/atlas/color";
import { useLabStore } from "@/lib/atlas/store";
import { MONTH_START, monthOf, ridgeInsight } from "@/lib/atlas/windYear";
import { linear, path } from "@/components/wiki/figures/kit";
import { MONTHS } from "../maps/LatitudeCharts";
import { Panel, useWidth } from "../ui";

/** Height of the highest hill: at most this, so hills overlap a little. */
const PEAK = 60;

/** Twelve average days stacked like hills. */
export function MonthRidge({ curves, source, years }: { curves: number[][]; source: string; years: number[] }) {
  const [ref, width] = useWidth(520);
  // On wide screens, level with the clock beside it.
  const ROW = width > 560 ? 37 : 33;
  const M = { top: PEAK - ROW + 8, right: 44, bottom: 24, left: 40 };
  const month = useLabStore((s) => monthOf(s.day));
  const setDay = useLabStore((s) => s.setDay);
  const insight = useMemo(() => ridgeInsight(curves), [curves]);
  const means = curves.map((c) => c.reduce((a, b) => a + b, 0) / 24);
  const best = Math.max(...means, 1e-6);
  const iw = width - M.left - M.right;
  const x = linear(0, 24, 0, iw);
  const top = Math.max(...curves.flat(), 1e-6);
  // Where wind blows at every hour the hills become walls, so keep each in its row.
  const floor = Math.max(...curves.map((c) => Math.min(...c))) / top;
  const h = linear(0, top, 0, Math.min(PEAK, (ROW - 4) / Math.max(floor, 0.01)));
  const H = M.top + 12 * ROW + M.bottom;

  return (
    <Panel
      title="The shape of every month"
      hint={`Average day in each month, ${years[0]} to ${years[years.length - 1]}, with each month's share of full power. ${source} Click a month to send the clock there.`}
      insight={insight}
    >
      <div ref={ref}>
        <svg width={width} height={H} role="img" aria-label={means.map((v, m) => `${MONTHS[m]} ${v.toFixed(0)}%`).join(", ")} className="block">
          {curves.map((curve, m) => {
            const on = m === month;
            // Midnight joins the last hour to the first, so hills reach both edges.
            const edge = (curve[0] + curve[23]) / 2;
            const pts = path([[0, -h(edge)], ...curve.map((v, i): [number, number] => [x(i + 0.5), -h(v)]), [iw, -h(edge)]]);
            return (
              <g key={m} transform={`translate(${M.left},${M.top + (m + 1) * ROW})`} className="cursor-pointer" onClick={() => setDay(MONTH_START[m] + 14)}>
                <path d={`${pts}L${iw},0L0,0Z`} fill={css(glow(0.15 + (means[m] / best) * 0.6))} fillOpacity={0.92} />
                <path d={pts} fill="none" stroke={on ? "#fff" : "#b0e8d0"} strokeWidth={on ? 2.2 : 1.2} />
                <line x2={iw} stroke={INK.surface} />
                <text x={-8} y={-4} textAnchor="end" fontSize={12} fontWeight={on ? 600 : 400} fill={on ? "#fff" : INK.text}>
                  {MONTHS[m]}
                </text>
                <text x={width - M.left} y={-4} textAnchor="end" fontSize={11} fill={on ? "#fff" : INK.muted} className="font-mono">
                  {means[m].toFixed(0)}%
                </text>
                <rect x={-M.left} y={-ROW} width={width} height={ROW} fill="transparent" />
              </g>
            );
          })}
          {[0, 4, 8, 12, 16, 20, 24].map((t) => (
            <text key={t} x={M.left + x(t)} y={H - 6} textAnchor="middle" fontSize={11} fill={INK.muted} className="font-mono">
              {String(t).padStart(2, "0")}
            </text>
          ))}
        </svg>
      </div>
    </Panel>
  );
}
