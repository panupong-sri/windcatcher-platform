"use client";

import { DELIVERED, INK } from "@/lib/atlas/color";
import type { SlicePoint } from "@/lib/atlas/thailand";
import { hoverEnd } from "@/lib/pointer";

const WIND_H = 84;
const LAND_H = 84;
const GAP = 22;
const TOP = 16;

/** Wind above, hills below, lined up with the map above them. */
export function SliceChart({ points, width, insight, column, onHover }: {
  points: SlicePoint[];
  width: number;
  insight: string;
  column: number | null;
  onHover: (column: number | null) => void;
}) {
  const x = (i: number) => ((i + 0.5) / points.length) * width;
  const fastest = Math.max(8, ...points.map((p) => p.speed ?? 0));
  const tallest = Math.max(400, ...points.map((p) => p.height));
  const windY = (v: number) => TOP + WIND_H * (1 - v / fastest);
  const base = TOP + WIND_H + GAP + LAND_H;
  const landY = (h: number) => base - (h / tallest) * LAND_H;
  const wind = points
    .map((p, i) => (p.speed === null ? "" : `${i && points[i - 1].speed !== null ? "L" : "M"}${x(i).toFixed(1)},${windY(p.speed).toFixed(1)}`))
    .join("");
  const hills = `M0,${base}${points.map((p, i) => `L${x(i).toFixed(1)},${landY(p.height).toFixed(1)}`).join("")}L${width},${base}Z`;
  const at = column === null ? null : points[column];

  return (
    <figure className="mt-4">
      <svg
        width={width}
        height={base + 16}
        role="img"
        aria-label="Wind and height along the slice, west to east"
        className="block touch-pan-y"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          onHover(Math.min(points.length - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * points.length))));
        }}
        {...hoverEnd(() => onHover(null))}
      >
        {[2, 4, 6, 8].map((v) => (
          <line key={v} x1={0} x2={width} y1={windY(v)} y2={windY(v)} stroke={INK.grid} />
        ))}
        <path d={wind} fill="none" stroke={DELIVERED} strokeWidth={2} strokeLinejoin="round" />
        {[2, 4, 6, 8].map((v) => (
          <text key={v} x={2} y={windY(v) - 3} fontSize={10} fill={INK.muted} stroke={INK.surface} strokeWidth={3} paintOrder="stroke" className="font-mono">
            {v}
            {v === 8 && " m/s"}
          </text>
        ))}
        <path d={hills} fill={INK.axis} />
        <text x={2} y={base - LAND_H - 4} fontSize={10} fill={INK.muted} className="font-mono">
          {Math.round(tallest)} m
        </text>
        <text x={0} y={base + 12} fontSize={10} fill={INK.muted}>West</text>
        <text x={width} y={base + 12} textAnchor="end" fontSize={10} fill={INK.muted}>East</text>
        {at && column !== null && (
          <g>
            <line x1={x(column)} x2={x(column)} y1={TOP} y2={base} stroke={INK.strong} strokeOpacity={0.6} />
            {at.speed !== null && <circle cx={x(column)} cy={windY(at.speed)} r={4} fill={DELIVERED} stroke={INK.surface} strokeWidth={2} />}
            <text x={x(column) + (column > points.length / 2 ? -8 : 8)} y={TOP - 4} textAnchor={column > points.length / 2 ? "end" : "start"} fontSize={11} fill={INK.strong} stroke={INK.surface} strokeWidth={3} paintOrder="stroke" className="font-mono">
              {at.speed !== null ? `${at.speed.toFixed(1)} m/s at ` : ""}{at.height} m
            </text>
          </g>
        )}
        <rect width={width} height={base} fill="transparent" />
      </svg>
      <figcaption className="mt-1 text-[13px] leading-relaxed text-haze-100">
        <span className="text-haze-400">Slice along the dashed line: wind on top, hills below. Heights are stretched.</span> {insight}
      </figcaption>
    </figure>
  );
}
