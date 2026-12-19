"use client";

import { useEffect, useMemo, useRef } from "react";
import { DELIVERED, INK, wake } from "@/lib/atlas/color";
import { compass, turned, wakeField, type Farm, type Layout, type Model, type Rose } from "@/lib/atlas/layout";

/** Share of wind speed lost at the bright end of the scale. */
export const MAP_MAX = 0.5;
const PIXELS = 300;
/** Everything is drawn in a 1000 × 1000 box around the middle of the farm. */
const C = 500;
const R = 385;
const RING = 12;
const PETAL = 88;

const RAMP = Array.from({ length: 256 }, (_, i) => wake(i / 255));

function at(deg: number, r: number): [number, number] {
  const a = (deg * Math.PI) / 180;
  return [C + r * Math.sin(a), C - r * Math.cos(a)];
}

export function wedge(deg: number, width: number, r0: number, r1: number): string {
  const p = (d: number, r: number) => at(d, r).map((v) => v.toFixed(1)).join(" ");
  const [a, b] = [deg - width / 2, deg + width / 2];
  return `M${p(a, r0)}L${p(a, r1)}A${r1} ${r1} 0 0 1 ${p(b, r1)}L${p(b, r0)}A${r0} ${r0} 0 0 0 ${p(a, r0)}Z`;
}

export function FarmMap({
  farm, rose, layout, spacing, turn, model, from, onTurn, onFrom,
}: {
  farm: Farm;
  rose: Rose;
  layout: Layout;
  spacing: number;
  turn: number;
  model: Model;
  from: number;
  onTurn: (deg: number) => void;
  onFrom: (deg: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ pointer: number; turn: number } | null>(null);

  const points = useMemo(() => turned(farm, layout, spacing, turn), [farm, layout, spacing, turn]);
  // The farm fills the circle at its widest spacing, so spreading it out shows.
  const reach = useMemo(() => {
    const widest = farm.spacings[farm.spacings.length - 1];
    const far = Math.max(...farm.points[layout].map(([x, y]) => Math.hypot(x, y)));
    return (layout === "row" ? far * spacing : far * Math.sqrt(widest * spacing)) * 1.12 + 3;
  }, [farm, layout, spacing]);
  const scale = R / reach;

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const frame = requestAnimationFrame(() => {
      const lost = wakeField(farm, model, points, from);
      const img = ctx.createImageData(PIXELS, PIXELS);
      const step = (2 * reach) / PIXELS;
      for (let j = 0, k = 0; j < PIXELS; j++) {
        const y = reach - (j + 0.5) * step;
        for (let i = 0; i < PIXELS; i++, k += 4) {
          const x = (i + 0.5) * step - reach;
          if (x * x + y * y > reach * reach * 1.02) continue;
          const c = RAMP[Math.min(255, Math.round((lost(x, y) / MAP_MAX) * 255))];
          img.data[k] = c[0];
          img.data[k + 1] = c[1];
          img.data[k + 2] = c[2];
          img.data[k + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [farm, model, points, from, reach]);

  const bearingOf = (e: React.PointerEvent) => {
    const b = box.current!.getBoundingClientRect();
    return (Math.atan2(e.clientX - b.left - b.width / 2, b.top + b.height / 2 - e.clientY) * 180) / Math.PI;
  };
  const grip = {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { pointer: bearingOf(e), turn };
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (drag.current) onTurn(drag.current.turn + bearingOf(e) - drag.current.pointer);
    },
    onPointerUp: () => (drag.current = null),
    onPointerCancel: () => (drag.current = null),
  };

  const n = rose.sectors.length;
  const most = Math.max(...rose.sectors.map((s) => s.freqPct));
  const size = Math.max(11, Math.min(17, 0.9 * scale));
  const knob = at(turn + 90, R);
  const arrow = at(from, R - 18);

  return (
    <div ref={box} className="relative mx-auto aspect-square w-full max-w-[640px] select-none">
      <canvas
        ref={canvas}
        width={PIXELS}
        height={PIXELS}
        aria-hidden
        className="absolute rounded-full"
        style={{ left: `${(C - R) / 10}%`, top: `${(C - R) / 10}%`, width: `${R / 5}%`, height: `${R / 5}%` }}
      />
      <svg viewBox="0 0 1000 1000" className="absolute inset-0 h-full w-full" role="group" aria-label={`Farm turned ${turn} degrees, wind from ${compass(from)}`}>
        <circle cx={C} cy={C} r={R} fill="none" stroke={INK.axis} strokeWidth="2" />
        {rose.sectors.map((s) => {
          const on = Math.abs(((s.dirDeg - from + 540) % 360) - 180) < 180 / n;
          return (
            <g key={s.dirDeg} className="group cursor-pointer" onClick={() => onFrom(s.dirDeg)}>
              <title>{`${compass(s.dirDeg)}: ${s.freqPct.toFixed(0)}% of the time`}</title>
              <path d={wedge(s.dirDeg, 360 / n, R + 4, R + RING + PETAL)} fill="transparent" />
              <path
                d={wedge(s.dirDeg, 360 / n - 2, R + RING, R + RING + Math.max(3, (PETAL * s.freqPct) / most))}
                fill={DELIVERED}
                className={on ? "opacity-100" : "opacity-45 group-hover:opacity-75"}
              />
            </g>
          );
        })}
        {/* Wind arrow, pointing the way the wind blows. */}
        <g transform={`translate(${arrow[0]} ${arrow[1]}) rotate(${from + 180})`}>
          <path d="M0 -26 L15 6 L0 -2 L-15 6 Z" fill={DELIVERED} stroke={INK.surface} strokeWidth="3" />
        </g>
        <text x={C} y={C - R + 40} textAnchor="middle" fontSize="26" fill={INK.text} className="max-sm:text-[34px]">
          N
        </text>
        {points.map(([x, y], i) => (
          <g key={i} transform={`translate(${C + x * scale} ${C - y * scale}) rotate(${from})`}>
            <line x1={-size} x2={size} y1="0" y2="0" stroke={INK.surface} strokeWidth="9" strokeLinecap="round" />
            <line x1={-size} x2={size} y1="0" y2="0" stroke={INK.strong} strokeWidth="5" strokeLinecap="round" />
          </g>
        ))}
      </svg>
      {/* A mouse can drag anywhere on the farm. A finger uses the handle, so the page still scrolls. */}
      <div
        {...grip}
        onPointerDown={(e) => {
          if (e.pointerType !== "touch") grip.onPointerDown(e);
        }}
        className="absolute cursor-grab rounded-full active:cursor-grabbing"
        style={{ left: `${(C - R) / 10}%`, top: `${(C - R) / 10}%`, width: `${R / 5}%`, height: `${R / 5}%` }}
      />
      <div
        {...grip}
        data-turn-handle
        aria-hidden
        className="absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none items-center justify-center active:cursor-grabbing"
        style={{ left: `${knob[0] / 10}%`, top: `${knob[1] / 10}%` }}
      >
        <span className="h-5 w-5 rounded-full border-2 border-night-950 bg-haze-100 ring-2 ring-haze-100/40" />
      </div>
    </div>
  );
}
