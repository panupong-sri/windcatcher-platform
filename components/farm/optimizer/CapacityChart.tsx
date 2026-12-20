"use client";

import { useState } from "react";
import { useWidth } from "@/components/atlas/ui";
import { ChartCard, INK, Readout, ticksTo } from "@/components/charts/chartKit";
import { capacityInsight, countUnder, isCapped, MAX_TURBINES, mwText } from "@/lib/optimizer";
import { hoverEnd } from "@/lib/pointer";
import type { SiteLimit } from "@/lib/types";

const M = { top: 12, right: 14, bottom: 34, left: 46 };
const H = 190;
const STEP = 0.1;

/** The most MW of one turbine the site holds, by the wake loss limit. */
export function CapacityChart({ limit, label, lossLimit }: { limit: SiteLimit; label: string; lossLimit: number }) {
  const [ref, width] = useWidth(480);
  const [at, setAt] = useState<number | null>(null);
  // The numbers of turbines that were tried cover 4 to 12%.
  const [low, high] = [Math.min(4, lossLimit), Math.max(12, lossLimit)];
  const mw = (loss: number) => (countUnder(limit, loss) * limit.ratedKw) / 1000;
  const points = Array.from({ length: Math.round((high - low) / STEP) + 1 }, (_, i) => low + i * STEP).map((loss) => ({ loss, mw: mw(loss + 1e-9) }));
  const ticks = ticksTo(Math.max(points[points.length - 1].mw, limit.ratedKw / 1000));
  const iw = width - M.left - M.right;
  const px = (v: number) => M.left + ((v - low) / (high - low)) * iw;
  const py = (v: number) => M.top + (1 - v / ticks[ticks.length - 1]) * H;
  const shown = at ?? lossLimit;
  const count = countUnder(limit, shown + 1e-9);
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const v = low + ((e.clientX - e.currentTarget.getBoundingClientRect().left - M.left) / iw) * (high - low);
    setAt(Math.min(high, Math.max(low, Math.round(v * 2) / 2)));
  };
  return (
    <ChartCard title="How many MW fit" hint={`The most ${label} this site holds, by the wake loss you accept. The dot is your limit.`}>
      <div ref={ref}>
        <svg width={width} height={M.top + H + M.bottom} role="img" aria-label={capacityInsight(limit, lossLimit)} className="block" {...hoverEnd(() => setAt(null), false)} onPointerMove={move} onPointerDown={move}>
          <rect width={width} height={M.top + H + M.bottom} fill="transparent" />
          {ticks.map((t) => (
            <g key={t}>
              <line x1={M.left} x2={width - M.right} y1={py(t)} y2={py(t)} stroke={t ? INK.grid : INK.axis} />
              <text x={M.left - 6} y={py(t)} textAnchor="end" dominantBaseline="central" fontSize={10} fill={INK.text}>
                {t.toLocaleString("en")}
              </text>
            </g>
          ))}
          {Array.from({ length: Math.floor(high / 2) - Math.ceil(low / 2) + 1 }, (_, i) => (Math.ceil(low / 2) + i) * 2).map((v) => (
            <text key={v} x={px(v)} y={M.top + H + 14} textAnchor="middle" fontSize={10} fill={INK.text}>{`${v}%`}</text>
          ))}
          <text x={M.left + iw / 2} y={M.top + H + 29} textAnchor="middle" fontSize={10} fill={INK.text}>
            Most wake loss to accept (upright: farm size, MW)
          </text>
          <path d={points.map((p, i) => (i ? `H${px(p.loss).toFixed(1)}V${py(p.mw).toFixed(1)}` : `M${px(p.loss).toFixed(1)},${py(p.mw).toFixed(1)}`)).join("")} fill="none" stroke={INK.power} strokeWidth={2} strokeLinejoin="round" />
          <circle cx={px(lossLimit)} cy={py(mw(lossLimit))} r={6} fill={INK.power} stroke={INK.strong} strokeWidth={2} />
          {at !== null && <circle cx={px(at)} cy={py(mw(at))} r={4} fill={INK.power} stroke="#fff" strokeWidth={2} />}
        </svg>
      </div>
      <Readout>
        {at !== null
          ? `At ${at}%: ${isCapped(count) ? "at least" : "about"} ${mwText((count * limit.ratedKw) / 1000)}, ${count} turbines${isCapped(count) ? `, where this page stops (${MAX_TURBINES})` : ""}.`
          : `${capacityInsight(limit, lossLimit)} Values between the tried farm sizes are estimates.`}
      </Readout>
    </ChartCard>
  );
}
