"use client";

import { useState } from "react";
import { DELIVERED, INK, LOST } from "@/lib/atlas/color";
import { compass, type Petal } from "@/lib/atlas/layout";
import { pct } from "@/lib/atlas/layoutInsights";
import { hoverEnd } from "@/lib/pointer";

const R = 118;
const C = 140;

/** Full petal from the centre out to r. */
function petalPath(deg: number, width: number, r0: number, r1: number): string {
  const p = (d: number, r: number) => {
    const a = (d * Math.PI) / 180;
    return `${(C + r * Math.sin(a)).toFixed(2)} ${(C - r * Math.cos(a)).toFixed(2)}`;
  };
  const [a, b] = [deg - width / 2, deg + width / 2];
  return `M${p(a, r0)}L${p(a, r1)}A${r1} ${r1} 0 0 1 ${p(b, r1)}L${p(b, r0)}A${r0} ${r0} 0 0 0 ${p(a, r0)}Z`;
}

export function WakeRose({ petals }: { petals: Petal[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const most = Math.max(...petals.map((p) => p.free));
  // Area, not length, carries the energy.
  const r = (e: number) => R * Math.sqrt(e / most);
  const width = 360 / petals.length - 2;
  const costliest = petals.reduce((a, b) => (b.lost > a.lost ? b : a));
  const shown = petals.find((p) => p.dirDeg === hover) ?? costliest;

  return (
    <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-4">
      <svg viewBox="0 0 280 280" className="w-full max-w-[300px]" role="img" aria-label="Energy by wind direction, with the part lost to wakes" {...hoverEnd(() => setHover(null))}>
        {[0.25, 0.5, 1].map((s) => (
          <circle key={s} cx={C} cy={C} r={R * Math.sqrt(s)} fill="none" stroke={INK.grid} />
        ))}
        {["N", "E", "S", "W"].map((d, i) => {
          const a = (i * Math.PI) / 2;
          return (
            <text key={d} x={C + 131 * Math.sin(a)} y={C - 131 * Math.cos(a) + 4} textAnchor="middle" fontSize="11" fill={INK.muted}>
              {d}
            </text>
          );
        })}
        {petals.map((p) => {
          const outer = r(p.free);
          const inner = r(p.free - p.lost);
          return (
            <g key={p.dirDeg} opacity={hover === null || hover === p.dirDeg ? 1 : 0.45} onPointerEnter={() => setHover(p.dirDeg)} onPointerDown={() => setHover(p.dirDeg)}>
              <path d={petalPath(p.dirDeg, width + 2, 0, R)} fill="transparent" />
              <path d={petalPath(p.dirDeg, width, 0, inner)} fill={DELIVERED} />
              <path d={petalPath(p.dirDeg, width, inner, outer)} fill={LOST} stroke={INK.surface} strokeWidth="0.75" />
            </g>
          );
        })}
      </svg>
      <dl className="grid min-w-44 grid-cols-[auto_auto] gap-x-6 gap-y-1.5 text-xs">
        <dt className="col-span-2 text-sm font-semibold text-haze-100">
          Wind from {compass(shown.dirDeg)}
          {hover === null && <span className="font-normal text-haze-400">, the costliest</span>}
        </dt>
        <dt className="flex items-center gap-2 text-haze-300">
          <span aria-hidden className="h-2.5 w-2.5" style={{ background: DELIVERED }} />
          Delivered
        </dt>
        <dd className="text-right font-mono text-haze-100">{(shown.free - shown.lost).toFixed(2)} GWh</dd>
        <dt className="flex items-center gap-2 text-haze-300">
          <span aria-hidden className="h-2.5 w-2.5" style={{ background: LOST }} />
          Lost to wakes
        </dt>
        <dd className="text-right font-mono text-haze-100">{shown.lost.toFixed(2)} GWh</dd>
        <dt className="text-haze-400">Share lost</dt>
        <dd className="text-right font-mono text-haze-100">{shown.free > 0 ? pct((100 * shown.lost) / shown.free) : "–"}</dd>
      </dl>
    </div>
  );
}
