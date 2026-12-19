"use client";

import { useState } from "react";
import { DELIVERED, INK } from "@/lib/atlas/color";
import type { Slice } from "@/lib/atlas/wind";
import { hoverEnd } from "@/lib/pointer";
import { useWidth } from "../ui";

const LEFT = 10;
const RIGHT = 10;
const GAP = 46;
const TOP = 24;

/** Three charts on one wind-speed axis: hours, power, energy. */
export function EnergyStack({ slices, windier, mean }: { slices: Slice[]; windier: Slice[]; mean: number }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  // Fills the tall panel on wide screens.
  const BAND = width > 520 ? 215 : 150;
  const last = slices[slices.length - 1].ws;
  const step = slices[1].ws - slices[0].ws;
  const x = (u: number) => LEFT + (u / last) * (width - LEFT - RIGHT);
  const bottom = (band: number) => TOP + band * (BAND + GAP) + BAND;
  const height = bottom(2) + 38;

  const max = (rows: Slice[], key: "hours" | "mwh" | "powerKw") => Math.max(...rows.map((s) => s[key]));
  const tops = { hours: max([...slices, ...windier], "hours"), powerKw: max(slices, "powerKw"), mwh: max([...slices, ...windier], "mwh") };
  const line = (rows: Slice[], key: "hours" | "mwh" | "powerKw", band: number) =>
    rows.map((s, i) => `${i ? "L" : "M"}${x(s.ws).toFixed(1)} ${(bottom(band) - (s[key] / tops[key]) * BAND).toFixed(1)}`).join("");
  const area = (rows: Slice[], key: "hours" | "mwh" | "powerKw", band: number) => `${line(rows, key, band)}L${x(last)} ${bottom(band)}L${x(0)} ${bottom(band)}Z`;

  const peak = slices.reduce((a, b) => (b.mwh > a.mwh ? b : a));
  const at = hover === null ? peak : slices[hover];
  // Read out whole m/s bins, which are easier to picture than quarter steps.
  const bin = slices.filter((s) => Math.abs(s.ws - at.ws) < 0.5 - 1e-9 || Math.abs(s.ws - at.ws + 0.5) < 1e-9);
  const sum = (key: "hours" | "mwh") => bin.reduce((t, s) => t + s[key], 0);
  const bands = [
    ["Hours in the year", `${Math.round(sum("hours")).toLocaleString("en-US")} h`],
    ["Power of the turbine", `${Math.round(at.powerKw).toLocaleString("en-US")} kW`],
    ["Energy in the year", `${Math.round(sum("mwh")).toLocaleString("en-US")} MWh`],
  ];

  return (
    <div ref={ref}>
      <p className="mb-1 text-xs text-haze-400">
        At <span className="font-mono text-haze-100">{at.ws.toFixed(1)} m/s</span>
        {hover === null && ", where most energy comes from"}
        {", counting half a m/s to each side"}
      </p>
      <svg
        width={width}
        height={height}
        role="img"
        aria-label="Hours, power and energy by wind speed"
        className="block touch-pan-y"
        {...hoverEnd(() => setHover(null), false)}
        onPointerMove={(e) => {
          const u = ((e.clientX - e.currentTarget.getBoundingClientRect().left - LEFT) / (width - LEFT - RIGHT)) * last;
          setHover(Math.min(slices.length - 1, Math.max(0, Math.round(u / step))));
        }}
      >
        {bands.map(([name, value], i) => (
          <g key={name}>
            {[0, 5, 10, 15, 20, 25].map((u) => (
              <line key={u} x1={x(u)} x2={x(u)} y1={bottom(i) - BAND} y2={bottom(i)} stroke={INK.grid} />
            ))}
            <text x={LEFT} y={bottom(i) - BAND - 8} fontSize="12" fill={INK.text}>
              {name}
            </text>
            <text x={width - RIGHT} y={bottom(i) - BAND - 8} textAnchor="end" fontSize="12" fill={INK.strong} className="font-mono">
              {value}
            </text>
          </g>
        ))}
        <path d={area(slices, "hours", 0)} fill={INK.muted} opacity="0.35" />
        <path d={line(slices, "hours", 0)} fill="none" stroke={INK.text} strokeWidth="2" />
        <path d={line(windier, "hours", 0)} fill="none" stroke={INK.strong} strokeWidth="1.25" strokeDasharray="4 4" />
        <path d={line(slices, "powerKw", 1)} fill="none" stroke={INK.text} strokeWidth="2" strokeLinejoin="round" />
        <path d={area(slices, "mwh", 2)} fill={DELIVERED} opacity="0.55" />
        <path d={line(slices, "mwh", 2)} fill="none" stroke={DELIVERED} strokeWidth="2" />
        <path d={line(windier, "mwh", 2)} fill="none" stroke={INK.strong} strokeWidth="1.25" strokeDasharray="4 4" />
        {[0, 1, 2].map((i) => (
          <line key={i} x1={LEFT} x2={width - RIGHT} y1={bottom(i)} y2={bottom(i)} stroke={INK.axis} />
        ))}
        {[0, 1, 2].map((i) => (
          <g key={i}>
            <line x1={x(at.ws)} x2={x(at.ws)} y1={bottom(i) - BAND} y2={bottom(i)} stroke={INK.strong} strokeOpacity="0.7" />
            <circle
              cx={x(at.ws)}
              cy={bottom(i) - ([at.hours / tops.hours, at.powerKw / tops.powerKw, at.mwh / tops.mwh][i]) * BAND}
              r="4.5"
              fill={INK.strong}
              stroke={INK.surface}
              strokeWidth="2"
            />
          </g>
        ))}
        {[0, 5, 10, 15, 20, 25].map((u) => (
          <text key={u} x={x(u)} y={bottom(2) + 16} textAnchor={u === 0 ? "start" : u === 25 ? "end" : "middle"} fontSize="11" fill={INK.muted}>
            {u}
          </text>
        ))}
        <text x={width / 2} y={height - 4} textAnchor="middle" fontSize="11" fill={INK.muted}>
          Wind speed at the hub, m/s
        </text>
      </svg>
      <p className="mt-3 flex items-center gap-2 text-xs text-haze-300">
        <svg width="22" height="6" aria-hidden>
          <line x1="0" x2="22" y1="3" y2="3" stroke={INK.strong} strokeWidth="1.5" strokeDasharray="4 4" />
        </svg>
        The same turbine with 1 m/s more wind on average ({mean.toFixed(1)} to {(mean + 1).toFixed(1)} m/s)
      </p>
    </div>
  );
}
