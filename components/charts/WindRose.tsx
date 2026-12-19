"use client";

import { useState } from "react";
import { hoverEnd } from "@/lib/pointer";
import type { WindSector } from "@/lib/types";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";

const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

// Sequential wind-accent ramp (light -> dark teal), one hue, ordered by mean speed.
const SPEED_RAMP = ["#eafbfa", "#bdeeea", "#5fd0c6", "#1ca89c", "#0e6e66"];

function lerpColor(t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const scaled = clamped * (SPEED_RAMP.length - 1);
  const i = Math.min(SPEED_RAMP.length - 2, Math.floor(scaled));
  const f = scaled - i;
  const c1 = hexToRgb(SPEED_RAMP[i]);
  const c2 = hexToRgb(SPEED_RAMP[i + 1]);
  const r = Math.round(c1[0] + (c2[0] - c1[0]) * f);
  const g = Math.round(c1[1] + (c2[1] - c1[1]) * f);
  const b = Math.round(c1[2] + (c2[2] - c1[2]) * f);
  return `rgb(${r},${g},${b})`;
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function polar(cx: number, cy: number, r: number, angleDeg: number): [number, number] {
  const rad = (angleDeg * Math.PI) / 180;
  return [cx + r * Math.sin(rad), cy - r * Math.cos(rad)];
}

function sectorPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  if (r <= 0.5) return "";
  const [x1, y1] = polar(cx, cy, r, startDeg);
  const [x2, y2] = polar(cx, cy, r, endDeg);
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
}

export function WindRose({ sectors }: { sectors: WindSector[] }) {
  const [hovered, setHovered] = useState<WindSector | null>(null);
  const size = 280;
  const cx = size / 2;
  const cy = size / 2;
  const outerR = size / 2 - 36;
  const maxFreq = Math.max(...sectors.map((s) => s.freqPct), 1);
  const minWs = Math.min(...sectors.map((s) => s.meanWs));
  const maxWs = Math.max(...sectors.map((s) => s.meanWs));
  const wsSpan = Math.max(maxWs - minWs, 0.1);
  const sectorWidth = 360 / sectors.length;
  const ringSteps = 4;

  return (
    <AnnotatedCard accent="wind" className="space-y-3">
      <div className="flex items-center justify-between">
        <AnnotationLabel>Wind rose — frequency by direction, shaded by mean speed</AnnotationLabel>
      </div>
      <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
        <svg viewBox={`0 0 ${size} ${size}`} className="h-64 w-64 shrink-0" role="img" aria-label="Wind rose">
          {Array.from({ length: ringSteps }, (_, i) => {
            const r = (outerR * (i + 1)) / ringSteps;
            return <circle key={i} cx={cx} cy={cy} r={r} fill="none" stroke="#D8E1EC" strokeWidth={1} />;
          })}
          {sectors.map((s, i) => {
            const r = (s.freqPct / maxFreq) * outerR;
            const start = s.dirDeg - sectorWidth / 2 + 1;
            const end = s.dirDeg + sectorWidth / 2 - 1;
            const t = (s.meanWs - minWs) / wsSpan;
            const isHovered = hovered?.dirDeg === s.dirDeg;
            return (
              <path
                key={i}
                d={sectorPath(cx, cy, r, start, end)}
                fill={lerpColor(t)}
                stroke={isHovered ? "#0e6e66" : "#ffffff"}
                strokeWidth={isHovered ? 2 : 1}
                onPointerEnter={() => setHovered(s)}
                {...hoverEnd(() => setHovered(null), false)}
                className="cursor-pointer transition-opacity"
                opacity={hovered && !isHovered ? 0.55 : 1}
              />
            );
          })}
          {COMPASS.map((label, i) => {
            const [x, y] = polar(cx, cy, outerR + 16, i * 45);
            return (
              <text
                key={label}
                x={x}
                y={y}
                textAnchor="middle"
                dominantBaseline="middle"
                className="fill-ink-600 font-mono text-[10px] font-medium"
              >
                {label}
              </text>
            );
          })}
          <text x={cx} y={cy - outerR - 4} textAnchor="middle" className="fill-muted-foreground font-mono text-[8px]">
            {maxFreq.toFixed(1)}%
          </text>
        </svg>

        <div className="min-w-0 flex-1 space-y-3">
          <div className="border border-paper-200 p-2.5 text-xs">
            {hovered ? (
              <>
                <div className="font-mono font-medium text-ink-900">{COMPASS[Math.round(hovered.dirDeg / 45) % 8]} sector ({hovered.dirDeg}°)</div>
                <div className="mt-1 text-ink-600">
                  Frequency <span className="font-mono text-ink-900">{hovered.freqPct}%</span> · Mean speed{" "}
                  <span className="font-mono text-ink-900">{hovered.meanWs} m/s</span>
                </div>
                <div className="text-ink-600">
                  Weibull A <span className="font-mono text-ink-900">{hovered.weibullA}</span> · k{" "}
                  <span className="font-mono text-ink-900">{hovered.weibullK}</span>
                </div>
              </>
            ) : (
              <span className="text-muted-foreground">Hover or tap a petal for sector detail.</span>
            )}
          </div>
          <div>
            <div className="mb-1 font-mono text-[10px] tracking-wide text-muted-foreground uppercase">Mean speed (m/s)</div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] text-ink-600">{minWs.toFixed(1)}</span>
              <div
                className="h-2.5 flex-1 rounded-full"
                style={{ background: `linear-gradient(to right, ${SPEED_RAMP.join(",")})` }}
              />
              <span className="font-mono text-[10px] text-ink-600">{maxWs.toFixed(1)}</span>
            </div>
          </div>
        </div>
      </div>
    </AnnotatedCard>
  );
}
