"use client";

import { useRef, useState } from "react";
import { DELIVERED, INK } from "@/lib/atlas/color";
import { extremes, type Model } from "@/lib/atlas/layout";
import { pct } from "@/lib/atlas/layoutInsights";
import { hoverEnd } from "@/lib/pointer";
import { useWidth } from "../ui";

const H = 250;
const M = { top: 22, right: 14, bottom: 38, left: 40 };

/** Round axis top and step for losses in %. */
export function lossAxis(max: number): number[] {
  const step = max <= 8 ? 2 : max <= 25 ? 5 : 10;
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
}

export function TurnCurve({
  models, model, turn, onTurn,
}: {
  models: { id: Model; name: string; curve: number[] }[];
  model: Model;
  turn: number;
  onTurn: (deg: number) => void;
}) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  // A finger that scrolls the page past the chart must not turn the farm.
  const start = useRef<number | null>(null);
  const curve = models.find((m) => m.id === model)!.curve;
  const high = curve.map((_, i) => Math.max(...models.map((m) => m.curve[i])));
  const low = curve.map((_, i) => Math.min(...models.map((m) => m.curve[i])));
  const ticks = lossAxis(Math.max(...high));
  const top = ticks[ticks.length - 1];
  const x = (d: number) => M.left + (d / 179) * (width - M.left - M.right);
  const y = (v: number) => H - M.bottom - (v / top) * (H - M.top - M.bottom);
  const line = (c: number[]) => c.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("");
  const band = `${line(high)}${[...low].reverse().map((v, i) => `L${x(179 - i).toFixed(1)} ${y(v).toFixed(1)}`).join("")}Z`;
  const { best, worst } = extremes(curve);
  const flat = curve[worst] - curve[best] < 0.5;

  const degree = (e: React.MouseEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    return Math.min(179, Math.max(0, Math.round(((px - M.left) / (width - M.left - M.right)) * 179)));
  };
  const shown = hover ?? turn;
  const anchor = (d: number) => (x(d) < 90 ? "start" : x(d) > width - 70 ? "end" : "middle");

  return (
    <div ref={ref}>
      <svg
        width={width}
        height={H}
        role="img"
        aria-label={`Wake loss by farm angle: ${pct(curve[best])} at ${best}°, ${pct(curve[worst])} at ${worst}°`}
        className="block cursor-ew-resize touch-pan-y"
        {...hoverEnd(() => setHover(null), false)}
        onPointerDown={(e) => {
          start.current = e.clientX;
          if (e.pointerType === "touch") return;
          e.currentTarget.setPointerCapture(e.pointerId);
          onTurn(degree(e));
        }}
        onClick={(e) => onTurn(degree(e))}
        onPointerMove={(e) => {
          const d = degree(e);
          if (e.buttons && start.current !== null && (e.pointerType !== "touch" || Math.abs(e.clientX - start.current) > 8)) {
            start.current = -1e4;
            onTurn(d);
          }
          if (e.pointerType !== "touch") setHover(d);
        }}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} stroke={t ? INK.grid : INK.axis} />
            <text x={M.left - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill={INK.muted}>
              {t}%
            </text>
          </g>
        ))}
        {[0, 45, 90, 135, 179].map((d) => (
          <text key={d} x={x(d)} y={H - M.bottom + 16} textAnchor={d === 179 ? "end" : "middle"} fontSize="11" fill={INK.muted}>
            {d === 179 ? 180 : d}°
          </text>
        ))}
        <text x={(M.left + width) / 2} y={H - 4} textAnchor="middle" fontSize="11" fill={INK.muted}>
          Farm turned clockwise
        </text>
        <path d={band} fill={INK.muted} opacity="0.22" />
        <path d={line(curve)} fill="none" stroke={DELIVERED} strokeWidth="2" strokeLinejoin="round" />
        {!flat &&
          ([[best, "best", 18], [worst, "worst", -10]] as const).map(([d, name, dy]) => (
            <g key={name}>
              <circle cx={x(d)} cy={y(curve[d])} r="3.5" fill={INK.surface} stroke={DELIVERED} strokeWidth="2" />
              {Math.abs(d - turn) > 12 && (
                <text x={x(d)} y={y(curve[d]) + (y(curve[d]) + dy > H - M.bottom - 4 ? -10 : dy)} textAnchor={anchor(d)} fontSize="11" fill={INK.strong} stroke={INK.surface} strokeWidth="3" paintOrder="stroke">
                  {name} {d}°, {pct(curve[d])}
                </text>
              )}
            </g>
          ))}
        {hover !== null && hover !== turn && <line x1={x(hover)} x2={x(hover)} y1={M.top} y2={H - M.bottom} stroke={INK.muted} strokeDasharray="3 3" />}
        <line x1={x(turn)} x2={x(turn)} y1={M.top - 6} y2={H - M.bottom} stroke={INK.strong} strokeWidth="1.5" />
        <circle cx={x(turn)} cy={y(curve[turn])} r="6" fill={INK.strong} stroke={INK.surface} strokeWidth="2" />
      </svg>
      <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-haze-400">
        <dt className="text-haze-300">At {shown}°</dt>
        {models.map((m) => (
          <dd key={m.id} className={m.id === model ? "text-haze-100" : ""}>
            {m.name} <span className="font-mono">{pct(m.curve[shown])}</span>
          </dd>
        ))}
      </dl>
    </div>
  );
}
