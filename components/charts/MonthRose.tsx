"use client";

import { useState } from "react";
import { hoverEnd } from "@/lib/pointer";
import { DIRECTIONS, MONTHS } from "@/lib/siteInsight";
import type { WindYear } from "@/lib/types";
import { BAND_COLORS, INK, Readout } from "./chartKit";
import { slice, spot } from "./rose";

const S = 300;
const C = S / 2;
const R = C - 26;
const STEP = 360 / 16;
/** Circles to draw, %, by how big the largest petal is. */
const RINGS = [[1, 4, 10], [2, 10, 20], [5, 20, 40], [10, 30, 70]];

export const bandNames = (bands: number[]) => [`under ${bands[0]}`, ...bands.slice(1).map((b, i) => `${bands[i]}–${b}`), `over ${bands[bands.length - 1]}`];
const total = (v: number[]) => v.reduce((a, b) => a + b, 0);

/** Where one month's wind comes from and how fast, over the outline of the year. */
export function MonthRose({ wind, month }: { wind: WindYear; month: number }) {
  const [at, setAt] = useState<number | null>(null);
  const { rosePct, yearRosePct, speedBands } = wind;
  // One scale for every month, so turning the clock shows real changes.
  const top = Math.max(...rosePct.flat().map(total), ...yearRosePct, 1);
  const ticks = RINGS.find((set) => top <= set[2] * 1.6)!.filter((t) => t <= top);
  // The area shows the share, so a petal twice as long doesn't look four times as big.
  const r = (v: number) => Math.sqrt(v / top) * R;
  const names = bandNames(speedBands);
  const petals = rosePct[month].map(total);
  const main = petals.indexOf(Math.max(...petals));
  const s = at ?? main;

  return (
    <div>
      <p className="text-xs text-ink-600">Where the wind comes from. Area is the share of hours; the dashed outline is the whole year.</p>
      <svg
        viewBox={`0 0 ${S} ${S}`}
        className="mx-auto mt-2 block h-auto w-full max-w-64"
        role="img"
        aria-label={`Wind rose for ${MONTHS[month]}. Most common: ${DIRECTIONS[main]}, ${petals[main].toFixed(0)}% of hours.`}
        {...hoverEnd(() => setAt(null))}
      >
        {ticks.map((t) => (
          <circle key={t} cx={C} cy={C} r={r(t)} fill="none" stroke={INK.grid} />
        ))}
        {rosePct[month].map((bands, d) => (
          <g key={d} onPointerEnter={() => setAt(d)} onPointerDown={() => setAt(d)} opacity={at !== null && at !== d ? 0.45 : 1}>
            <path d={slice(S, d * STEP, STEP / 2, 0, R)} fill="transparent" />
            {bands.map((v, b) => {
              const from = total(bands.slice(0, b));
              return v > 0 && <path key={b} d={slice(S, d * STEP, STEP / 2 - 1.5, r(from), r(from + v))} fill={BAND_COLORS[b]} stroke="#fff" strokeWidth={0.8} />;
            })}
          </g>
        ))}
        <path
          d={`M${yearRosePct.map((v, d) => `${spot(S, d * STEP - STEP / 2, r(v))}A${r(v)},${r(v)} 0 0 1 ${spot(S, d * STEP + STEP / 2, r(v))}`).join("L")}Z`}
          fill="none"
          stroke={INK.strong}
          strokeWidth={1.2}
          strokeDasharray="3 3"
          pointerEvents="none"
        />
        {ticks.map((t) => (
          <text key={t} x={C + Math.sin(STEP * 0.0087) * r(t)} y={C - Math.cos(STEP * 0.0087) * r(t)} dy="0.32em" textAnchor="middle" fontSize={9} className="max-sm:text-[11px]" fill={INK.text} stroke="#fff" strokeWidth={3} paintOrder="stroke" pointerEvents="none">
            {`${t}%`}
          </text>
        ))}
        {[0, 2, 4, 6, 8, 10, 12, 14].map((d) => {
          const [x, y] = spot(S, d * STEP, R + 14).split(",");
          return (
            <text key={d} x={x} y={y} dy="0.32em" textAnchor="middle" fontSize={11} fontWeight={d % 4 ? 400 : 600} fill={INK.text}>
              {DIRECTIONS[d]}
            </text>
          );
        })}
      </svg>
      <ul className="mt-1 flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs text-ink-600" aria-label="Wind speed, m/s">
        {names.map((name, b) => (
          <li key={name} className="flex items-center gap-1.5">
            <span aria-hidden className="size-2.5" style={{ backgroundColor: BAND_COLORS[b] }} />
            {name}
            {b === names.length - 1 && " m/s"}
          </li>
        ))}
      </ul>
      <Readout>
        <strong className="text-ink-900">{`${at === null ? "Most common: " : ""}${DIRECTIONS[s]}, ${petals[s].toFixed(0)}% of hours`}</strong>
        {` (${yearRosePct[s].toFixed(0)}% over the year). ${rosePct[month][s].map((v, b) => `${names[b]} m/s: ${v.toFixed(0)}%`).join(", ")}.`}
      </Readout>
    </div>
  );
}
