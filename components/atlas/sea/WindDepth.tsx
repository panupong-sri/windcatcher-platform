"use client";

import { useCallback, useState } from "react";
import { DELIVERED, INK } from "@/lib/atlas/color";
import { BIN, windBins, type Sea } from "@/lib/atlas/sea";
import { hoverEnd } from "@/lib/pointer";
import { Legend } from "../ui";

const M = { t: 24, r: 12, b: 40, l: 60 };
const DEEP = INK.axis;

/** Sea area by wind speed, split by whether a fixed foundation can reach the
 * bottom. Grows with its panel, so it ends level with the map beside it. */
export function WindDepth({ sea }: { sea: Sea }) {
  const [size, setSize] = useState({ width: 600, height: 360 });
  const [hover, setHover] = useState<number | null>(null);
  const box = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const watch = new ResizeObserver(([e]) => setSize({ width: Math.max(200, Math.round(e.contentRect.width)), height: Math.round(e.contentRect.height) }));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const { width, height } = size;
  const bins = windBins(sea);
  const ridge = sea.places.huaibong.ws;
  const from = bins[0].from;
  const to = Math.max(bins[bins.length - 1].from + BIN, ridge + BIN);
  const top = Math.ceil(Math.max(...bins.map((b) => b.fixed + b.deep)) / 20000) * 20000;
  const x = (v: number) => M.l + ((v - from) / (to - from)) * (width - M.l - M.r);
  const y = (v: number) => height - M.b - (v / top) * (height - M.t - M.b);
  const bar = x(from + BIN) - x(from) - 2;
  const at = hover === null ? null : bins[hover];
  const km2 = (v: number) => `${(Math.round(v / 100) * 100).toLocaleString("en-US")} km²`;
  return (
    <>
      <Legend items={[{ id: "fixed", name: `Up to ${sea.fixed} m deep`, color: DELIVERED }, { id: "deep", name: "Deeper", color: DEEP }]} />
      <div ref={box} className="relative mt-3 min-h-80 flex-1">
        <svg
          width={width}
          height={height}
          className="absolute inset-0 block touch-pan-y"
          role="img"
          aria-label={bins.map((b) => `${b.from} to ${b.from + BIN} m/s: ${km2(b.fixed)} shallow, ${km2(b.deep)} deeper`).join(". ")}
          {...hoverEnd(() => setHover(null))}
        >
          {[0, 1, 2, 3, 4].map((i) => (top / 4) * i).map((v) => (
            <g key={v}>
              <line x1={M.l} x2={width - M.r} y1={y(v)} y2={y(v)} stroke={v ? INK.grid : INK.axis} />
              <text x={M.l - 8} y={y(v)} dy="0.34em" textAnchor="end" fontSize={11} fill={INK.muted} className="font-mono">
                {v.toLocaleString("en-US")}
              </text>
            </g>
          ))}
          <text x={0} y={10} fontSize={11} fill={INK.text}>
            km²
          </text>
          {bins.map((b, i) => (
            <g key={b.from} opacity={hover === null || hover === i ? 1 : 0.5} onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)}>
              <rect x={x(b.from)} y={M.t} width={bar + 2} height={height - M.t - M.b} fill="transparent" />
              <rect x={x(b.from) + 1} y={y(b.fixed)} width={bar} height={y(0) - y(b.fixed)} fill={DELIVERED} />
              <rect x={x(b.from) + 1} y={y(b.fixed + b.deep)} width={bar} height={Math.max(0, y(b.fixed) - y(b.fixed + b.deep) - 2)} fill={DEEP} />
            </g>
          ))}
          {Array.from({ length: Math.floor(to) - Math.ceil(from) + 1 }, (_, i) => Math.ceil(from) + i).map((v) => (
            <text key={v} x={x(v)} y={height - M.b + 17} textAnchor="middle" fontSize={11} fill={INK.muted} className="font-mono">
              {v}
            </text>
          ))}
          <text x={width - M.r} y={height - 5} textAnchor="end" fontSize={11} fill={INK.text}>
            Average wind, m/s
          </text>
          <line x1={x(ridge)} x2={x(ridge)} y1={M.t} y2={y(0)} stroke={INK.strong} strokeWidth={1.5} />
          <text x={x(ridge) - 7} y={M.t + 10} textAnchor="end" fontSize={12} fill={INK.strong} stroke={INK.surface} strokeWidth={3} paintOrder="stroke">
            Huai Bong, {ridge.toFixed(1)} m/s
          </text>
        </svg>
      </div>
      <p className="min-h-5 font-mono text-xs text-haze-300">
        {at && `${at.from.toFixed(1)} to ${(at.from + BIN).toFixed(1)} m/s: ${km2(at.fixed)} shallow, ${km2(at.deep)} deeper`}
      </p>
    </>
  );
}
