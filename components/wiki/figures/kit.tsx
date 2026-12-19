"use client";

/**
 * Tiny SVG chart kit for the WindCatcher wiki figures. Hand-rolled rather
 * than Chart.js so every figure shares one look (hairline grid, 2px lines,
 * surface-ringed markers) and can mix plot marks with schematic drawings in
 * the same coordinate space.
 */
import { useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { hoverEnd } from "@/lib/pointer";
import { cn } from "@/lib/utils";

/** Chart colors, taken from the palette in app/globals.css. The
 * four series hues pass the dataviz validator at the CVD floor band, so every
 * multi-series figure also carries a legend and/or direct labels. */
export const C = {
  sun: "#e28a1e",
  blue: "#2f73b8",
  green: "#1f9d6b",
  red: "#b3462f",
  ink: "#17202b",
  muted: "#5b6778",
  grid: "#e9eef5",
  axis: "#c9d4e2",
  surface: "#fbfcfe",
  sky: "#eff5fb",
  ghost: "#b9c4d2",
};

export type Scale = ((v: number) => number) & { invert: (px: number) => number; domain: [number, number] };

export function linear(d0: number, d1: number, r0: number, r1: number): Scale {
  // Rounded to 0.01 px: server (Node) and browser Math.pow/exp can differ in the
  // last few bits, which would otherwise trip React's SSR hydration check.
  const f = ((v: number) => Math.round((r0 + ((v - d0) / (d1 - d0 || 1)) * (r1 - r0)) * 100) / 100) as Scale;
  f.invert = (px: number) => d0 + ((px - r0) / (r1 - r0 || 1)) * (d1 - d0);
  f.domain = [d0, d1];
  return f;
}

/** Evenly spaced "nice" ticks (1/2/5 × 10^k steps) covering [min, max]. */
export function niceTicks(min: number, max: number, count = 5): number[] {
  const span = max - min || 1;
  const raw = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(min / step - 1e-9) * step; v <= max + 1e-9; v += step) out.push(Number(v.toFixed(10)));
  return out;
}

export function path(pts: [number, number][]): string {
  return pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`).join("");
}

export function fmt(v: number, digits = 0): string {
  return v.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** Narrowest a drawing may get on a phone before it scrolls sideways, so its
 * labels stay readable. Use with the class `max-sm:min-w-(--figure-min)`. */
export function figureMin(width: number): CSSProperties {
  return { "--figure-min": `${Math.round(width * 0.86)}px` } as CSSProperties;
}

/* ------------------------------------------------------------------ frame */

export function Figure({
  title,
  caption,
  controls,
  stats,
  children,
  className,
}: {
  title: string;
  caption?: ReactNode;
  controls?: ReactNode;
  stats?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <figure className={cn("my-5 border border-paper-200 bg-paper-0", className)}>
      <div className="flex items-baseline justify-between gap-3 border-b border-paper-100 px-4 py-2.5">
        <span className="font-mono text-[11px] font-medium tracking-wide text-blueprint-600 uppercase">{title}</span>
        <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
          interactive<span className="sm:hidden"> · swipe ↔</span>
        </span>
      </div>
      {controls && <div className="flex flex-wrap items-end gap-x-6 gap-y-3 border-b border-paper-100 px-4 py-3">{controls}</div>}
      <div className="px-2 pt-3 pb-1 max-sm:overflow-x-auto sm:px-4">{children}</div>
      {stats && <div className="flex flex-wrap gap-x-6 gap-y-2 border-t border-paper-100 px-4 py-2.5">{stats}</div>}
      {caption && <figcaption className="border-t border-paper-100 px-4 py-2.5 text-xs leading-relaxed text-muted-foreground">{caption}</figcaption>}
    </figure>
  );
}

/** Static illustration frame (no "interactive" badge). */
export function Illustration({ title, caption, children }: { title: string; caption?: ReactNode; children: ReactNode }) {
  return (
    <figure className="my-5 border border-paper-200 bg-paper-0">
      <div className="border-b border-paper-100 max-sm:flex max-sm:items-baseline max-sm:justify-between max-sm:gap-3 px-4 py-2.5">
        <span className="font-mono text-[11px] font-medium tracking-wide text-blueprint-600 uppercase">{title}</span>
        <span className="shrink-0 font-mono text-[10px] text-muted-foreground sm:hidden">swipe ↔</span>
      </div>
      <div className="px-2 py-3 max-sm:overflow-x-auto sm:px-4">{children}</div>
      {caption && <figcaption className="border-t border-paper-100 px-4 py-2.5 text-xs leading-relaxed text-muted-foreground">{caption}</figcaption>}
    </figure>
  );
}

export function Stat({ label, value, unit, hint }: { label: string; value: string; unit?: string; hint?: string }) {
  return (
    <div className="min-w-[88px]">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="font-mono text-sm font-semibold text-ink-900">
        {value}
        {unit && <span className="ml-0.5 text-xs font-normal text-muted-foreground">{unit}</span>}
      </div>
      {hint && <div className="text-[10px] text-muted-foreground">{hint}</div>}
    </div>
  );
}

export function Range({
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  digits = 0,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  digits?: number;
  onChange: (v: number) => void;
}) {
  const id = useId();
  return (
    <div className="w-full min-w-[150px] flex-1 sm:max-w-[220px]">
      <label htmlFor={id} className="flex justify-between text-[11px] text-muted-foreground">
        <span>{label}</span>
        <span className="font-mono text-ink-900">
          {fmt(value, digits)}
          {unit}
        </span>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 h-1.5 w-full cursor-pointer accent-blueprint-600"
      />
    </div>
  );
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label?: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div>
      {label && <div className="mb-1 text-[11px] text-muted-foreground">{label}</div>}
      <div className="inline-flex max-w-full flex-wrap border border-paper-200" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={o.value === value}
            onClick={() => onChange(o.value)}
            className={cn(
              "px-2.5 py-1 text-xs transition-colors",
              o.value === value ? "bg-blueprint-600 text-paper-0" : "bg-paper-0 text-ink-600 hover:bg-paper-50"
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export type LegendItem = { label: string; color: string; kind?: "line" | "dash" | "area" | "bar" | "dot" };

export function Legend({ items }: { items: LegendItem[] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 px-2 pb-1 text-[11px] text-ink-600">
      {items.map((it) => (
        <span key={it.label} className="inline-flex items-center gap-1.5">
          <svg width="16" height="10" aria-hidden>
            {it.kind === "bar" ? (
              <rect x="1" y="1" width="14" height="8" rx="2" fill={it.color} />
            ) : it.kind === "area" ? (
              <rect x="1" y="1" width="14" height="8" rx="2" fill={it.color} opacity={0.35} />
            ) : it.kind === "dot" ? (
              <circle cx="8" cy="5" r="4" fill={it.color} />
            ) : (
              <line x1="1" x2="15" y1="5" y2="5" stroke={it.color} strokeWidth={2} strokeDasharray={it.kind === "dash" ? "3 2" : undefined} />
            )}
          </svg>
          {it.label}
        </span>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------- plot */

export type PlotCtx = { x: Scale; y: Scale; iw: number; ih: number };

export type HoverRow = { label: string; value: string; color?: string; y?: number };
export type HoverInfo = { x: number; title: string; rows: HoverRow[] };

/**
 * Cartesian plot with hairline grid, axes and an optional crosshair tooltip.
 * `hover(xValue)` returns what to show for the pointer's x position; rows
 * with a `y` get a ringed marker on the crosshair.
 */
export function Plot({
  width = 640,
  height = 260,
  margin: marginIn = { t: 12, r: 16, b: 34, l: 48 },
  xDomain,
  yDomain,
  xTicks,
  yTicks,
  xFmt = (v) => fmt(v),
  yFmt = (v) => fmt(v),
  xLabel,
  yLabel,
  hover,
  children,
  ariaLabel,
}: {
  width?: number;
  height?: number;
  margin?: { t: number; r: number; b: number; l: number };
  xDomain: [number, number];
  yDomain: [number, number];
  xTicks?: number[];
  yTicks?: number[];
  xFmt?: (v: number) => string;
  yFmt?: (v: number) => string;
  xLabel?: string;
  yLabel?: string;
  hover?: (x: number) => HoverInfo | null;
  children: (ctx: PlotCtx) => ReactNode;
  ariaLabel: string;
}) {
  // leave headroom above the top tick for the y-axis title
  const margin = { ...marginIn, t: Math.max(marginIn.t, yLabel ? 26 : 0) };
  const iw = width - margin.l - margin.r;
  const ih = height - margin.t - margin.b;
  const x = linear(xDomain[0], xDomain[1], 0, iw);
  const y = linear(yDomain[0], yDomain[1], ih, 0);
  const xt = xTicks ?? niceTicks(xDomain[0], xDomain[1], 6);
  const yt = yTicks ?? niceTicks(yDomain[0], yDomain[1], 4);
  const svgRef = useRef<SVGSVGElement>(null);
  const [info, setInfo] = useState<HoverInfo | null>(null);

  function onMove(e: React.PointerEvent) {
    if (!hover || !svgRef.current) return;
    const r = svgRef.current.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * width - margin.l;
    if (px < 0 || px > iw) return setInfo(null);
    setInfo(hover(x.invert(px)));
  }

  const hx = info ? x(info.x) : 0;
  const flip = info ? hx > iw * 0.62 : false;

  return (
    <div className="relative max-sm:min-w-(--figure-min)" style={figureMin(width)}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        className="block h-auto w-full touch-pan-x touch-pan-y select-none"
        role="img"
        aria-label={ariaLabel}
        onPointerMove={onMove}
        {...hoverEnd(() => setInfo(null))}
        onPointerDown={onMove}
      >
        <g transform={`translate(${margin.l},${margin.t})`}>
          {yt.map((v) => (
            <g key={`y${v}`}>
              <line x1={0} x2={iw} y1={y(v)} y2={y(v)} stroke={C.grid} strokeWidth={1} />
              <text x={-8} y={y(v)} dy="0.32em" textAnchor="end" fontSize={10.5} fill={C.muted} className="font-mono">
                {yFmt(v)}
              </text>
            </g>
          ))}
          {xt.map((v) => (
            <text key={`x${v}`} x={x(v)} y={ih + 16} textAnchor="middle" fontSize={10.5} fill={C.muted} className="font-mono">
              {xFmt(v)}
            </text>
          ))}
          <line x1={0} x2={iw} y1={ih} y2={ih} stroke={C.axis} strokeWidth={1} />
          {xLabel && (
            <text x={iw} y={ih + 30} textAnchor="end" fontSize={10.5} fill={C.muted}>
              {xLabel}
            </text>
          )}
          {yLabel && (
            <text x={-margin.l + 2} y={-12} fontSize={10.5} fill={C.muted}>
              {yLabel}
            </text>
          )}
          {children({ x, y, iw, ih })}
          {info && (
            <g pointerEvents="none">
              <line x1={hx} x2={hx} y1={0} y2={ih} stroke={C.muted} strokeWidth={1} opacity={0.5} />
              {info.rows
                .filter((r) => r.y !== undefined && r.color)
                .map((r) => (
                  <circle key={r.label} cx={hx} cy={y(r.y!)} r={4.5} fill={r.color} stroke={C.surface} strokeWidth={2} />
                ))}
            </g>
          )}
          <rect x={0} y={0} width={iw} height={ih} fill="transparent" />
        </g>
      </svg>
      {info && (
        <div
          className="pointer-events-none absolute top-1 z-10 min-w-[140px] border border-paper-200 bg-paper-0/95 px-2.5 py-1.5 text-[11px] shadow-sm"
          style={
            flip
              ? { right: `${((width - margin.l - hx + 10) / width) * 100}%` }
              : { left: `${((margin.l + hx + 10) / width) * 100}%` }
          }
        >
          <div className="mb-0.5 font-medium text-ink-900">{info.title}</div>
          {info.rows.map((r) => (
            <div key={r.label} className="flex items-center justify-between gap-3 text-ink-600">
              <span className="inline-flex items-center gap-1.5">
                {r.color && <span className="inline-block h-2 w-2 rounded-full" style={{ background: r.color }} />}
                {r.label}
              </span>
              <span className="font-mono text-ink-900">{r.value}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Arrowhead marker; reference as `url(#${id})` in marker-end. */
export function ArrowDefs({ id, color = C.muted }: { id: string; color?: string }) {
  return (
    <defs>
      <marker id={id} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M0,0 L10,5 L0,10 z" fill={color} />
      </marker>
    </defs>
  );
}
