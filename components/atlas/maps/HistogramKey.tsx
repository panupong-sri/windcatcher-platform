"use client";

import { useRef } from "react";
import { css, glow, INK } from "@/lib/atlas/color";
import { brightness, histogram, LAYERS, valueAt, type Layer } from "@/lib/atlas/maps";
import { TextButton, useWidth } from "../ui";

const BINS = 48;
const H = 54;

/** Colour key and distribution in one. Drag to keep only part of the range. */
export function HistogramKey({
  layer,
  values,
  weights,
  range,
  pick,
  onPick,
}: {
  layer: Layer;
  values: Float32Array;
  weights: number[];
  range: [number, number];
  /** Kept part of the range, 0 to 1 on the colour scale. */
  pick: [number, number] | null;
  onPick: (pick: [number, number] | null) => void;
}) {
  const [ref, width] = useWidth(360);
  const start = useRef(0);
  const bars = histogram(values, weights, layer, range, BINS);
  const top = Math.max(...bars);
  const { format } = LAYERS[layer];
  const known = values.filter(Number.isFinite);
  const slack = (range[1] - range[0]) * 0.001;
  const beyond = Math.max(...known) > range[1] + slack;
  const below = Math.min(...known) < range[0] - slack;
  const step = width / BINS;
  const kept = pick ? bars.reduce((s, b, i) => (inside(i, pick) ? s + b : s), 0) : 1;

  function drag(e: React.PointerEvent<SVGSVGElement>) {
    if (e.type === "pointermove" && e.buttons === 0) return;
    const r = e.currentTarget.getBoundingClientRect();
    const t = Math.min(0.9999, Math.max(0, (e.clientX - r.left) / r.width));
    if (e.type === "pointerdown") {
      e.currentTarget.setPointerCapture(e.pointerId);
      start.current = t;
    }
    const [a, b] = [Math.min(t, start.current), Math.max(t, start.current)];
    onPick([Math.floor(a * BINS) / BINS, (Math.floor(b * BINS) + 1) / BINS]);
  }

  return (
    <div>
      <div ref={ref}>
        <svg width={width} height={H + 8} className="block cursor-ew-resize touch-pan-y select-none" onPointerDown={drag} onPointerMove={drag} role="img" aria-label={`Colour key: ${format(range[0])} to ${format(range[1])}. Bar height shows the share of land.`}>
          {bars.map((b, i) => {
            const on = !pick || inside(i, pick);
            return (
              <g key={i} opacity={on ? 1 : 0.2} fill={css(glow(brightness(layer, (i + 0.5) / BINS)))}>
                <rect x={i * step} width={Math.max(1, step - 1)} y={H - (b / top) * (H - 2)} height={(b / top) * (H - 2)} />
                <rect x={i * step} width={step + 0.5} y={H + 1} height={7} />
              </g>
            );
          })}
          <rect width={width} height={H + 8} fill="transparent" />
        </svg>
        <div className="mt-1 flex justify-between font-mono text-[11px] text-haze-400">
          {[0, 0.25, 0.5, 0.75, 1].map((t) => (
            <span key={t}>
              {t === 0 && below && "≤ "}
              {t === 1 && beyond && "≥ "}
              {format(valueAt(layer, t, range))}
            </span>
          ))}
        </div>
      </div>
      <div className="mt-2 flex min-h-7 flex-wrap items-center justify-between gap-2 text-xs text-haze-400">
        <span>
          <span style={{ color: INK.text }}>Brighter is better for wind power.</span>{" "}
          {pick ? `Showing ${(kept * 100).toFixed(0)}% of land.` : "Bars show how much land has each value. Drag across them to filter the map."}
        </span>
        {pick && <TextButton onClick={() => onPick(null)}>Show all</TextButton>}
      </div>
    </div>
  );
}

const inside = (bin: number, [a, b]: [number, number]) => (bin + 0.5) / BINS >= a && (bin + 0.5) / BINS <= b;
