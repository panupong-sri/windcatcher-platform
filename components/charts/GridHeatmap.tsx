"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { hoverEnd } from "@/lib/pointer";
import { DEFAULT_RAMP, makeColorFn } from "@/lib/colorRamp";

export type HeatmapMarker = { id: number; x: number; y: number; highlighted?: boolean; label?: string };

export function GridHeatmap({
  data,
  xValues,
  yValues,
  xLabel,
  yLabel,
  valueLabel,
  valueUnit,
  colorRamp = DEFAULT_RAMP,
  domain,
  markers,
  onMarkerClick,
  smooth = true,
  height = 320,
  yInverted = false,
}: {
  data: number[][];
  xValues: number[];
  yValues: number[];
  xLabel: string;
  yLabel: string;
  valueLabel: string;
  valueUnit: string;
  colorRamp?: string[];
  domain?: [number, number];
  markers?: HeatmapMarker[];
  onMarkerClick?: (id: number) => void;
  smooth?: boolean;
  height?: number;
  /** True when yValues increase downward on screen (e.g. real-world y where +y is "up" but rows are ordered south->north). */
  yInverted?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(600);
  const [hover, setHover] = useState<{ px: number; py: number; row: number; col: number } | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w) setContainerWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const [vMin, vMax] = useMemo<[number, number]>(() => {
    if (domain) return domain;
    let mn = Infinity;
    let mx = -Infinity;
    for (const row of data) for (const v of row) {
      if (v < mn) mn = v;
      if (v > mx) mx = v;
    }
    if (!Number.isFinite(mn)) return [0, 1];
    return [mn, mx === mn ? mn + 1 : mx];
  }, [data, domain]);

  const colorFn = useMemo(() => makeColorFn(colorRamp), [colorRamp]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || data.length === 0 || data[0].length === 0) return;
    const rows = data.length;
    const cols = data[0].length;

    const off = document.createElement("canvas");
    off.width = cols;
    off.height = rows;
    const offCtx = off.getContext("2d");
    if (!offCtx) return;
    const img = offCtx.createImageData(cols, rows);
    for (let r = 0; r < rows; r++) {
      const srcRow = yInverted ? rows - 1 - r : r;
      for (let c = 0; c < cols; c++) {
        const v = data[srcRow][c];
        const t = (v - vMin) / (vMax - vMin);
        const [red, g, b] = colorFn(t);
        const idx = (r * cols + c) * 4;
        img.data[idx] = red;
        img.data[idx + 1] = g;
        img.data[idx + 2] = b;
        img.data[idx + 3] = 255;
      }
    }
    offCtx.putImageData(img, 0, 0);

    const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    canvas.width = containerWidth * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${containerWidth}px`;
    canvas.style.height = `${height}px`;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = smooth;
    ctx.imageSmoothingQuality = "high";
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(off, 0, 0, cols, rows, 0, 0, canvas.width, canvas.height);
  }, [data, vMin, vMax, colorFn, containerWidth, height, smooth, yInverted]);

  function handlePoint(e: React.PointerEvent<HTMLDivElement>) {
    if (data.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const cols = data[0].length;
    const rows = data.length;
    const col = Math.min(cols - 1, Math.max(0, Math.floor((px / rect.width) * cols)));
    const rowOnScreen = Math.min(rows - 1, Math.max(0, Math.floor((py / rect.height) * rows)));
    const row = yInverted ? rows - 1 - rowOnScreen : rowOnScreen;
    setHover({ px, py, row, col });
  }

  const legendStops = colorRamp.join(",");

  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="font-mono text-[10px] tracking-wide text-muted-foreground uppercase">{yLabel}</span>
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-[10px] text-ink-500">
            {vMin.toFixed(1)} {valueUnit}
          </span>
          <div className="h-2 w-16 rounded-full" style={{ background: `linear-gradient(to right, ${legendStops})` }} />
          <span className="font-mono text-[10px] text-ink-500">
            {vMax.toFixed(1)} {valueUnit}
          </span>
        </div>
      </div>
      <div
        ref={containerRef}
        className="relative border border-paper-200"
        style={{ height }}
        {...hoverEnd(() => setHover(null))}
        onPointerMove={handlePoint}
        onPointerDown={handlePoint}
      >
        <canvas ref={canvasRef} className="block" />
        {markers?.map((m) => {
          const xMin = xValues[0];
          const xMax = xValues[xValues.length - 1];
          const yMin = yValues[0];
          const yMax = yValues[yValues.length - 1];
          const leftPct = ((m.x - xMin) / (xMax - xMin)) * 100;
          const topPctRaw = ((m.y - yMin) / (yMax - yMin)) * 100;
          const topPct = yInverted ? 100 - topPctRaw : topPctRaw;
          return (
            <button
              key={m.id}
              type="button"
              data-compact
              onClick={() => onMarkerClick?.(m.id)}
              className={cn(
                "absolute flex h-4 w-4 after:absolute after:-inset-1.5 pointer-coarse:after:-inset-3 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-[8px] font-bold",
                m.highlighted ? "z-10 border-negative bg-negative text-white" : "border-ink-900 bg-white/80 text-ink-900 hover:border-wind-600"
              )}
              style={{ left: `${leftPct}%`, top: `${topPct}%` }}
              title={m.label ?? `Turbine ${m.id}`}
            >
              {onMarkerClick ? m.id : ""}
            </button>
          );
        })}
        {hover && data.length > 0 && (
          <div
            className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded border border-paper-200 bg-card px-2 py-1 font-mono text-[10px] whitespace-nowrap text-ink-900 shadow-draft"
            style={{ left: hover.px, top: Math.max(0, hover.py - 8) }}
          >
            {xLabel} {xValues[hover.col]?.toFixed(1)} · {yLabel} {yValues[hover.row]?.toFixed(1)}
            <br />
            {valueLabel}: {data[hover.row]?.[hover.col]?.toFixed(1)} {valueUnit}
          </div>
        )}
      </div>
      <div className="mt-1 text-center font-mono text-[10px] tracking-wide text-muted-foreground uppercase">{xLabel}</div>
    </div>
  );
}
