"use client";

import { useEffect, useRef } from "react";
import { DEFAULT_RAMP, makeColorFn } from "@/lib/colorRamp";
import { C } from "@/components/wiki/figures/kit";

/**
 * Raster field painted into an offscreen <canvas>, then shown as an SVG
 * <image> so it scales with the figure's viewBox exactly like the overlays
 * (turbines, labels) drawn on top. (A <canvas> inside <foreignObject> is NOT
 * scaled by the viewBox in Safari, which misplaced the heatmaps.) The href is
 * set in an effect, so it's client-only and can't cause a hydration mismatch.
 * `values` is row-major, row 0 at the top, each value already in [0, 1].
 */
export function Heatmap({
  x,
  y,
  width,
  height,
  nx,
  ny,
  values,
  ramp = DEFAULT_RAMP,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  nx: number;
  ny: number;
  values: Float32Array;
  ramp?: string[];
}) {
  const ref = useRef<SVGImageElement>(null);
  useEffect(() => {
    const el = ref.current;
    const cv = document.createElement("canvas");
    cv.width = nx;
    cv.height = ny;
    const ctx = cv.getContext("2d");
    if (!el || !ctx) return;
    const color = makeColorFn(ramp);
    const img = ctx.createImageData(nx, ny);
    for (let i = 0; i < nx * ny; i++) {
      const [r, g, b] = color(values[i]);
      img.data[i * 4] = r;
      img.data[i * 4 + 1] = g;
      img.data[i * 4 + 2] = b;
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    el.setAttribute("href", cv.toDataURL());
  }, [values, nx, ny, ramp]);

  return (
    <g>
      <rect x={x} y={y} width={width} height={height} fill={C.grid} />
      <image ref={ref} x={x} y={y} width={width} height={height} preserveAspectRatio="none" />
    </g>
  );
}

/** Horizontal color bar with end/mid labels, in SVG coordinates. */
export function ColorBar({
  x,
  y,
  width,
  ramp = DEFAULT_RAMP,
  labels,
  title,
}: {
  x: number;
  y: number;
  width: number;
  ramp?: string[];
  labels: [string, string, string];
  title: string;
}) {
  const id = `cb-${ramp.join("").replace(/#/g, "")}`;
  return (
    <g transform={`translate(${x},${y})`}>
      <defs>
        <linearGradient id={id}>
          {ramp.map((c, i) => (
            <stop key={c} offset={`${(i / (ramp.length - 1)) * 100}%`} stopColor={c} />
          ))}
        </linearGradient>
      </defs>
      <text x={0} y={-4} fontSize={10} fill={C.muted}>
        {title}
      </text>
      <rect x={0} y={0} width={width} height={8} rx={2} fill={`url(#${id})`} stroke={C.axis} strokeWidth={0.5} />
      {labels.map((l, i) => (
        <text key={i} x={(width * i) / 2} y={20} textAnchor={i === 0 ? "start" : i === 2 ? "end" : "middle"} fontSize={10} fill={C.muted} className="font-mono">
          {l}
        </text>
      ))}
    </g>
  );
}
