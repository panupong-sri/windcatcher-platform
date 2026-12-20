"use client";

import { useState } from "react";
import { useWidth } from "@/components/atlas/ui";
import { ridgeInsight } from "@/lib/atlas/windYear";
import { makeColorFn } from "@/lib/colorRamp";
import { hoverEnd } from "@/lib/pointer";
import { MONTHS } from "@/lib/siteInsight";
import type { PowerYear } from "@/lib/types";
import { ChartCard, INK, Readout, SPEED_RAMP } from "./chartKit";

const PEAK = 58;
const ROW = 32;
const M = { top: PEAK - ROW + 10, right: 42, bottom: 22, left: 40 };
const color = makeColorFn(SPEED_RAMP);
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const kwText = (kw: number) => (kw >= 10_000 ? `${(kw / 1000).toFixed(1)} MW` : `${kw.toLocaleString("en", { maximumFractionDigits: kw < 10 ? 1 : 0 })} kW`);

/** Twelve average days of power, stacked like hills. */
export function PowerHills({ power, ratedKw, month, onMonth }: { power: PowerYear; ratedKw: number; month: number; onMonth: (m: number) => void }) {
  const [ref, width] = useWidth(520);
  const [at, setAt] = useState<{ m: number; h: number } | null>(null);
  const curves = power.hourKw.map((row) => row.map((kw) => (100 * kw) / ratedKw));
  const means = curves.map(mean);
  const best = Math.max(...means, 1e-6);
  const top = Math.max(...curves.flat(), 1e-6);
  // Where the wind blows at every hour the hills become walls, so keep each in its row.
  const floor = Math.max(...curves.map((c) => Math.min(...c))) / top;
  const peak = Math.min(PEAK, (ROW - 4) / Math.max(floor, 0.01));
  const iw = width - M.left - M.right;
  const x = (h: number) => (h / 24) * iw;
  const y = (v: number) => -(v / top) * peak;
  const H = M.top + 12 * ROW + M.bottom;
  const read = (e: React.PointerEvent<SVGGElement>, m: number) => {
    const left = e.currentTarget.ownerSVGElement!.getBoundingClientRect().left + M.left;
    setAt({ m, h: Math.min(23, Math.max(0, Math.floor(((e.clientX - left) / iw) * 24))) });
  };

  return (
    <ChartCard title="Power: the shape of every month" hint="An average day in each month, in local solar time, with that month's share of full power. Click a month to turn the clock there.">
      <div ref={ref}>
        <svg width={width} height={H} role="img" aria-label={means.map((v, m) => `${MONTHS[m]} ${v.toFixed(0)}% of full power`).join(", ")} className="block select-none" {...hoverEnd(() => setAt(null))}>
          {curves.map((curve, m) => {
            const on = m === month;
            const edge = (curve[0] + curve[23]) / 2;
            const pts = `M${[[0, y(edge)], ...curve.map((v, h) => [x(h + 0.5), y(v)]), [iw, y(edge)]].map((p) => p.map((v) => v.toFixed(1)).join(",")).join("L")}`;
            return (
              <g key={m} transform={`translate(${M.left},${M.top + (m + 1) * ROW})`} className="cursor-pointer" onClick={() => onMonth(m)} onPointerMove={(e) => read(e, m)} onPointerDown={(e) => read(e, m)}>
                {on && <rect x={-M.left} y={-ROW + 1} width={width} height={ROW} fill="#fdf0dc" />}
                <path d={`${pts}L${iw},0L0,0Z`} fill={`rgb(${color(0.15 + 0.85 * (means[m] / best)).join(",")})`} fillOpacity={0.94} />
                <path d={pts} fill="none" stroke="#fff" strokeWidth={3} />
                <path d={pts} fill="none" stroke={on ? INK.strong : INK.power} strokeWidth={on ? 2 : 1.2} strokeLinejoin="round" />
                <line x2={iw} stroke={INK.axis} strokeWidth={0.6} />
                {at?.m === m && <circle cx={x(at.h + 0.5)} cy={y(curve[at.h])} r={4} fill={INK.power} stroke="#fff" strokeWidth={2} />}
                <text x={-8} y={-5} textAnchor="end" fontSize={11} fontWeight={on ? 700 : 400} fill={on ? INK.strong : INK.text}>
                  {MONTHS[m].slice(0, 3)}
                </text>
                <text x={width - M.left - 2} y={-5} textAnchor="end" fontSize={11} fontWeight={on ? 700 : 400} fill={on ? INK.strong : INK.text} className="font-mono">
                  {means[m] > 0 && means[m] < 1 ? "<1%" : `${means[m].toFixed(0)}%`}
                </text>
                <rect x={-M.left} y={-ROW} width={width} height={ROW} fill="transparent" />
              </g>
            );
          })}
          {[0, 4, 8, 12, 16, 20, 24].map((h) => (
            <text key={h} x={M.left + x(h)} y={H - 6} textAnchor="middle" fontSize={10} fill={INK.text}>
              {String(h).padStart(2, "0")}
            </text>
          ))}
        </svg>
      </div>
      <Readout>
        {at
          ? `${MONTHS[at.m]}, ${String(at.h).padStart(2, "0")}:00 to ${String((at.h + 1) % 24).padStart(2, "0")}:00: ${kwText(power.hourKw[at.m][at.h])} on average, ${curves[at.m][at.h].toFixed(0)}% of full power.`
          : means.some((v) => v > 0)
            ? ridgeInsight(curves)
            : "The wind here is too weak to make any power."}
      </Readout>
    </ChartCard>
  );
}
