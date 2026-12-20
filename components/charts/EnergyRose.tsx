"use client";

import { useState } from "react";
import { hoverEnd } from "@/lib/pointer";
import { DIRECTIONS, directionName, energyText, mainDirection } from "@/lib/siteInsight";
import type { DirectionEnergy } from "@/lib/types";
import { ChartCard, HAND, INK, LOST, Readout } from "./chartKit";
import { slice, spot } from "./rose";

const S = 340;
const R = S / 2 - 26;

/** Energy by wind direction, with what wakes take on the outside. */
export function EnergyRose({ bars, wd, onPick }: { bars: DirectionEnergy[]; /** Direction on the wake map. */ wd?: number; onPick?: (wd: number) => void }) {
  const [at, setAt] = useState<number | null>(null);
  const isFarm = bars.some((b) => b.lostGwh > 0);
  const top = Math.max(...bars.map((b) => b.aepGwh + b.lostGwh), 1e-9);
  // The area shows the energy.
  const r = (v: number) => Math.sqrt(v / top) * R;
  const step = 360 / bars.length;
  const main = mainDirection(bars, (b) => b.aepGwh);
  const total = bars.reduce((a, b) => a + b.aepGwh, 0);
  const b = at === null ? null : bars[at];
  const free = b ? b.aepGwh + b.lostGwh : 0;

  return (
    <ChartCard
      title={isFarm ? "Energy made and lost, by wind direction" : "Energy by wind direction"}
      hint={`Where the wind comes from when the energy is made. Area is energy a year.${onPick ? " Click a direction to see its wakes on the map." : ""}`}
    >
      <svg
        viewBox={`0 0 ${S} ${S}`}
        className="mx-auto block h-auto w-full max-w-96"
        role="img"
        aria-label={`Most energy comes with wind from around ${directionName(main.wdDeg)}: ${Math.round(100 * main.share)}%.`}
        {...hoverEnd(() => setAt(null))}
      >
        {[0.5, 1].map((v) => (
          <circle key={v} cx={S / 2} cy={S / 2} r={R * v} fill="none" stroke={INK.grid} />
        ))}
        {bars.map((bar, i) => {
          const [made, all] = [r(bar.aepGwh), r(bar.aepGwh + bar.lostGwh)];
          return (
            <g key={bar.wdDeg} className={onPick && "cursor-pointer"} opacity={at !== null && at !== i ? 0.45 : 1} onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)} onClick={() => onPick?.(bar.wdDeg)}>
              <path d={slice(S, bar.wdDeg, step / 2, 0, R)} fill="transparent" />
              {made > 0 && <path d={slice(S, bar.wdDeg, step / 2 - 0.35, 0, made)} fill={INK.wind} />}
              {all - made > 0.3 && <path d={slice(S, bar.wdDeg, step / 2 - 0.35, made, all)} fill={LOST} />}
            </g>
          );
        })}
        {wd !== undefined && (
          <g pointerEvents="none">
            <path d={`M${spot(S, wd, 6)}L${spot(S, wd, R)}`} stroke={HAND} strokeWidth={2.5} />
            <circle cx={spot(S, wd, R).split(",")[0]} cy={spot(S, wd, R).split(",")[1]} r={6} fill={HAND} stroke="#fff" strokeWidth={2} />
          </g>
        )}
        {DIRECTIONS.map((name, d) => {
          if (d % 2) return null;
          const [x, y] = spot(S, d * 22.5, R + 15).split(",");
          return (
            <text key={name} x={x} y={y} dy="0.32em" textAnchor="middle" fontSize={11} fontWeight={d % 4 ? 400 : 600} fill={INK.text}>
              {name}
            </text>
          );
        })}
      </svg>
      {isFarm && (
        <ul className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-ink-600">
          {[["Energy made", INK.wind], ["Lost to wakes", LOST]].map(([name, color]) => (
            <li key={name} className="flex items-center gap-1.5">
              <span aria-hidden className="size-2.5" style={{ backgroundColor: color }} />
              {name}
            </li>
          ))}
        </ul>
      )}
      <Readout>
        {b
          ? `Wind from ${b.wdDeg}° (${directionName(b.wdDeg)}): ${energyText(b.aepGwh * 1000)} a year${isFarm ? `. Wakes take ${free > 0 ? ((100 * b.lostGwh) / free).toFixed(1) : 0}%, ${energyText(b.lostGwh * 1000)}` : ""}.`
          : total > 0
            ? `${Math.round(100 * main.share)}% of the energy comes with wind from the 45° around ${directionName(main.wdDeg)}.`
            : "The wind here is too weak to make any energy."}
      </Readout>
    </ChartCard>
  );
}
