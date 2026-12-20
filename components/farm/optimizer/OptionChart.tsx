"use client";

import { useState } from "react";
import { useWidth } from "@/components/atlas/ui";
import { INK, ticksTo } from "@/components/charts/chartKit";
import { PATTERN_COLOR, PATTERNS } from "@/lib/optimizer";
import { hoverEnd } from "@/lib/pointer";
import type { LayoutOption } from "@/lib/types";

const M = { top: 10, right: 14, bottom: 34, left: 46 };
/** Keeps dots at the ends off the axis labels. */
const PAD = 10;

/** Round ticks that cover a range, which need not start at zero. */
function ticksOver(low: number, high: number): number[] {
  const step = ticksTo(Math.max(high - low, 1e-6))[1];
  const from = Math.floor(low / step + 1e-9) * step;
  return Array.from({ length: Math.ceil((high - from) / step - 1e-9) + 1 }, (_, i) => Number((from + i * step).toPrecision(8)));
}

/** One line per layout type. Every point is a layout that can be chosen. */
export function OptionChart({
  options, chosen, x, y, xLabel, yLabel, limit, fromZero = false, height = 190, hover, onHover, onPick, label,
}: {
  options: LayoutOption[];
  chosen: LayoutOption;
  x: (o: LayoutOption) => number;
  y: (o: LayoutOption) => number;
  xLabel: string;
  yLabel: string;
  limit?: { value: number; label: string };
  fromZero?: boolean;
  height?: number;
  hover: LayoutOption | null;
  onHover: (o: LayoutOption | null) => void;
  onPick: (o: LayoutOption) => void;
  label: string;
}) {
  const [ref, width] = useWidth(480);
  const ys = [...options.map(y), ...(limit ? [limit.value] : [])];
  const yt = ticksOver(fromZero ? 0 : Math.min(...ys), Math.max(...ys));
  const xt = ticksOver(Math.min(...options.map(x)), Math.max(...options.map(x)));
  const iw = width - M.left - M.right;
  const px = (v: number) => M.left + PAD + ((v - xt[0]) / (xt[xt.length - 1] - xt[0] || 1)) * (iw - 2 * PAD);
  const py = (v: number) => M.top + (1 - (v - yt[0]) / (yt[yt.length - 1] - yt[0] || 1)) * height;
  const nearest = (e: React.MouseEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const far = (o: LayoutOption) => Math.hypot(px(x(o)) - (e.clientX - box.left), py(y(o)) - (e.clientY - box.top));
    return options.reduce((a, b) => (far(b) < far(a) ? b : a));
  };
  const dot = (o: LayoutOption, r: number, ring: string) => (
    <circle cx={px(x(o))} cy={py(y(o))} r={r} fill={PATTERN_COLOR[o.pattern]} stroke={ring} strokeWidth={2} />
  );
  return (
    <div ref={ref}>
      <svg
        width={width}
        height={M.top + height + M.bottom}
        role="img"
        aria-label={label}
        className="block cursor-pointer"
        {...hoverEnd(() => onHover(null), false)}
        onPointerMove={(e) => onHover(nearest(e))}
        onClick={(e) => onPick(nearest(e))}
      >
        <rect width={width} height={M.top + height + M.bottom} fill="transparent" />
        {yt.map((t) => (
          <g key={t}>
            <line x1={M.left} x2={width - M.right} y1={py(t)} y2={py(t)} stroke={INK.grid} />
            <text x={M.left - 6} y={py(t)} textAnchor="end" dominantBaseline="central" fontSize={10} fill={INK.text}>
              {t.toLocaleString("en")}
            </text>
          </g>
        ))}
        {xt.map((t) => (
          <text key={t} x={px(t)} y={M.top + height + 14} textAnchor="middle" fontSize={10} fill={INK.text}>
            {t.toLocaleString("en")}
          </text>
        ))}
        <text x={M.left + iw / 2} y={M.top + height + 29} textAnchor="middle" fontSize={10} fill={INK.text}>
          {`${xLabel} (upright: ${yLabel})`}
        </text>
        {limit && (
          <g>
            <line x1={M.left} x2={width - M.right} y1={py(limit.value)} y2={py(limit.value)} stroke={INK.strong} strokeDasharray="4 3" />
            <text x={width - M.right} y={py(limit.value) + (py(limit.value) < M.top + 12 ? 13 : -5)} textAnchor="end" fontSize={10} fill={INK.strong} stroke="#fff" strokeWidth={3} paintOrder="stroke">
              {limit.label}
            </text>
          </g>
        )}
        {PATTERNS.map((p) => {
          const own = options.filter((o) => o.pattern === p);
          return (
            <g key={p}>
              <path d={`M${own.map((o) => `${px(x(o)).toFixed(1)},${py(y(o)).toFixed(1)}`).join("L")}`} fill="none" stroke={PATTERN_COLOR[p]} strokeWidth={2} strokeLinejoin="round" />
              {own.length === 1 && dot(own[0], 4, "#fff")}
            </g>
          );
        }).filter((_, i) => options.some((o) => o.pattern === PATTERNS[i]))}
        {hover && dot(hover, 5, "#fff")}
        {dot(chosen, 6, INK.strong)}
      </svg>
    </div>
  );
}

export function useHover() {
  return useState<LayoutOption | null>(null);
}
