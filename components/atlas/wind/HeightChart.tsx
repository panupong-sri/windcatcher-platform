"use client";

import { DELIVERED, INK } from "@/lib/atlas/color";
import { atHeight, capacityFactor, HIGHEST_HUB, lowestHub, type Turbine, type Wind } from "@/lib/atlas/wind";
import { useWidth } from "../ui";

const DRAWING = 340;
const M = { top: 12, bottom: 24, left: 34 };
const ROW = 26;
/** Top of the drawing: the largest rotor on the tallest tower. */
const SKY = 252;
const BARS = [60, 80, 100, 120, 140, 160];

export function HeightChart({ ws, turbine, wind, hub, onHub }: { ws: number[]; turbine: Turbine; wind: Wind; hub: number; onHub: (h: number) => void }) {
  const [ref, width] = useWidth();
  // On phones the bars go below the drawing.
  const narrow = width < 480;
  const y = (h: number) => DRAWING - M.bottom - (h / SKY) * (DRAWING - M.top - M.bottom);
  const meters = y(0) - y(1);
  const split = narrow ? width + 10 : M.left + (width - M.left) * 0.52;
  const barsFrom = narrow ? -6 : split;
  const r = (turbine.diameter / 2) * meters;
  const mast = M.left + r + 6;
  const arrows = mast + r * 0.35 + 14;
  const top = atHeight(wind, 240);
  const speed = (h: number) => (atHeight(wind, h) / top) * (split - arrows - 14);
  const floor = lowestHub(turbine);
  const cf = (h: number) => capacityFactor(ws, turbine, atHeight(wind, h), wind.k);
  const most = cf(HIGHEST_HUB);
  const bar = (h: number) => (cf(h) / most) * (width - barsFrom - 92);
  const rows = BARS.filter((h) => h >= floor);
  const rowY = (h: number) => (narrow ? DRAWING + 34 + (rows.length - 1 - rows.indexOf(h)) * ROW : y(h));
  const H = narrow ? DRAWING + 34 + rows.length * ROW + (floor > BARS[0] ? 14 : 0) : DRAWING;

  return (
    <div ref={ref}>
      <svg width={width} height={H} className="block" role="group" aria-label={`Wind and energy by height, hub at ${hub} m`}>
        {[0, 50, 100, 150, 200].map((h) => (
          <g key={h}>
            <line x1={M.left} x2={split - 10} y1={y(h)} y2={y(h)} stroke={h ? INK.grid : INK.axis} />
            <text x={M.left - 6} y={y(h) + 4} textAnchor="end" fontSize="11" fill={INK.muted}>
              {h}
            </text>
          </g>
        ))}
        <text x={M.left} y={DRAWING - 6} fontSize="11" fill={INK.muted}>
          Height, m
        </text>
        {/* Wind profile */}
        {[10, 30, 50, 70, 90, 110, 130, 150, 170, 190, 210, 230].map((h) => {
          const end = arrows + speed(h);
          const inRotor = Math.abs(h - hub) <= turbine.diameter / 2;
          const color = inRotor ? DELIVERED : INK.axis;
          return (
            <g key={h} stroke={color} strokeWidth={inRotor ? 2 : 1.5} fill="none">
              <path d={`M${arrows} ${y(h)}H${end.toFixed(1)}m-5 -3.5l5 3.5l-5 3.5`} />
            </g>
          );
        })}
        {/* Turbine, to scale */}
        <path d={`M${mast - 3} ${y(0)}L${mast - 1.5} ${y(hub)}H${mast + 1.5}L${mast + 3} ${y(0)}Z`} fill={INK.text} />
        <circle cx={mast} cy={y(hub)} r={r} fill={DELIVERED} opacity="0.12" />
        {[0, 120, 240].map((a) => (
          <path key={a} d={`M-1.6 0L-0.6 ${-r}H0.6L1.6 0Z`} fill={INK.strong} transform={`translate(${mast} ${y(hub)}) rotate(${a})`} />
        ))}
        <circle cx={mast} cy={y(hub)} r="3" fill={INK.strong} />
        {/* Energy with the hub at each height */}
        <text x={barsFrom + 34} y={rowY(HIGHEST_HUB) - (narrow ? 18 : 24)} fontSize="11" fill={INK.muted}>
          Capacity factor
        </text>
        {rows.map((h) => {
          const on = h === hub;
          return (
            <g key={h} className="group cursor-pointer" onClick={() => onHub(h)}>
              <title>{`Hub at ${h} m: ${cf(h).toFixed(1)}%`}</title>
              <rect x={barsFrom} y={rowY(h) - ROW / 2} width={width - barsFrom} height={ROW} fill="transparent" />
              <text x={barsFrom + 28} y={rowY(h) + 4} textAnchor="end" fontSize="11" fill={on ? INK.strong : INK.muted}>
                {h}
              </text>
              <rect x={barsFrom + 34} y={rowY(h) - 6} width={Math.max(2, bar(h))} height={12} rx={2} fill={on ? DELIVERED : INK.axis} className={on ? "" : "group-hover:opacity-80"} />
              <text x={barsFrom + 42 + Math.max(2, bar(h))} y={rowY(h) + 4} fontSize="12" fill={on ? INK.strong : INK.text} className="font-mono">
                {cf(h).toFixed(1)}%
              </text>
            </g>
          );
        })}
        {floor > BARS[0] && (
          <text x={barsFrom + 34} y={rowY(rows[0]) + ROW} fontSize="11" fill={INK.muted}>
            Rotor needs {floor} m or more
          </text>
        )}
      </svg>
    </div>
  );
}
