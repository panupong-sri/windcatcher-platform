"use client";

import { useMemo, useState } from "react";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { cn } from "@/lib/utils";
import type { PerTurbineResult } from "@/lib/types";

const RAMP = ["#eafbfa", "#bdeeea", "#5fd0c6", "#1ca89c", "#0e6e66"];

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function lerp(t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const scaled = clamped * (RAMP.length - 1);
  const i = Math.min(RAMP.length - 2, Math.floor(scaled));
  const f = scaled - i;
  const [r1, g1, b1] = hexToRgb(RAMP[i]);
  const [r2, g2, b2] = hexToRgb(RAMP[i + 1]);
  return `rgb(${Math.round(r1 + (r2 - r1) * f)},${Math.round(g1 + (g2 - g1) * f)},${Math.round(b1 + (b2 - b1) * f)})`;
}

export function FarmLayoutMap({
  perTurbine,
  selectedId,
  onSelect,
  diameterM,
}: {
  perTurbine: PerTurbineResult[];
  selectedId: number;
  onSelect: (id: number) => void;
  diameterM: number;
}) {
  const [colorBy, setColorBy] = useState<"aep" | "wakeLoss">("wakeLoss");

  const margin = Math.max(diameterM * 2, 100);
  const xs = perTurbine.map((p) => p.x);
  const ys = perTurbine.map((p) => p.y);
  const minX = Math.min(...xs) - margin;
  const maxX = Math.max(...xs) + margin;
  const minY = Math.min(...ys) - margin;
  const maxY = Math.max(...ys) + margin;
  const width = Math.max(maxX - minX, 200);
  const height = Math.max(maxY - minY, 200);
  const viewBox = `${minX} ${-maxY} ${width} ${height}`;
  const r = Math.max(diameterM / 2, width / 120);

  const [vMin, vMax] = useMemo(() => {
    const vals = perTurbine.map((p) => (colorBy === "aep" ? p.aepGwh : p.wakeLossPct));
    return [Math.min(...vals), Math.max(...vals, Math.min(...vals) + 0.01)];
  }, [perTurbine, colorBy]);

  return (
    <AnnotatedCard accent="wind" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <AnnotationLabel>Farm layout — click a turbine to inspect it</AnnotationLabel>
        <div className="flex gap-1.5">
          {(["wakeLoss", "aep"] as const).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColorBy(c)}
              className={cn(
                "border px-2 py-0.5 font-mono text-[10px] uppercase",
                colorBy === c ? "border-wind-500 bg-wind-50 text-wind-700" : "border-paper-200 text-ink-600"
              )}
            >
              {c === "aep" ? "Color: AEP" : "Color: wake loss"}
            </button>
          ))}
        </div>
      </div>
      <svg viewBox={viewBox} className="h-72 w-full border border-paper-200 bg-paper-50">
        {perTurbine.map((p) => {
          const v = colorBy === "aep" ? p.aepGwh : p.wakeLossPct;
          const t = (v - vMin) / (vMax - vMin || 1);
          const isSelected = p.id === selectedId;
          return (
            <g key={p.id} transform={`translate(${p.x}, ${-p.y})`} onClick={() => onSelect(p.id)} className="cursor-pointer">
              <circle r={r} fill={lerp(t)} stroke={isSelected ? "#b3462f" : "#0e6e66"} strokeWidth={isSelected ? width / 150 : width / 400} />
              {isSelected && <circle r={r / 3} fill="#b3462f" />}
              <text y={-r - width / 100} textAnchor="middle" className="fill-ink-700 font-mono [font-size:calc(var(--label)*1px)] max-sm:[font-size:calc(var(--label)*2px)]" style={{ "--label": width / 55 } as React.CSSProperties}>
                {p.id}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="flex items-center justify-end gap-1.5">
        <span className="font-mono text-[10px] text-ink-500">{vMin.toFixed(1)}{colorBy === "aep" ? " GWh" : "%"}</span>
        <div className="h-2 w-16 rounded-full" style={{ background: `linear-gradient(to right, ${RAMP.join(",")})` }} />
        <span className="font-mono text-[10px] text-ink-500">{vMax.toFixed(1)}{colorBy === "aep" ? " GWh" : "%"}</span>
      </div>
    </AnnotatedCard>
  );
}
