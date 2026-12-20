"use client";

import { useState } from "react";
import { useWidth } from "@/components/atlas/ui";
import { ChartCard, INK, LOSS_RAMP, Readout } from "@/components/charts/chartKit";
import { makeColorFn } from "@/lib/colorRamp";
import { hoverEnd } from "@/lib/pointer";
import { energyText } from "@/lib/siteInsight";
import type { PerTurbineResult } from "@/lib/types";

const H = 250;
const PAD = 26;
const color = makeColorFn(LOSS_RAMP);

/** The farm seen from above, each turbine coloured by its wake loss. */
export function FarmLayoutMap({ perTurbine, selectedId, onSelect, diameterM }: { perTurbine: PerTurbineResult[]; /** Null for the whole farm. */ selectedId: number | null; onSelect: (id: number) => void; diameterM: number }) {
  const [ref, width] = useWidth(480);
  const [at, setAt] = useState<number | null>(null);
  const [xs, ys, losses] = [perTurbine.map((p) => p.x), perTurbine.map((p) => p.y), perTurbine.map((p) => p.wakeLossPct)];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = Math.min((width - 2 * PAD) / Math.max(x1 - x0, 4 * diameterM), (H - 2 * PAD) / Math.max(y1 - y0, 4 * diameterM));
  const [low, high] = [Math.min(...losses), Math.max(...losses)];
  // Nearest neighbours decide how big a dot can be.
  const gap = Math.min(...perTurbine.flatMap((a, i) => perTurbine.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y))), 40 / scale) * scale;
  const r = Math.max(4, Math.min(13, gap * 0.42));
  const shown = perTurbine.find((p) => p.id === (at ?? selectedId));
  const ordered = [...perTurbine].sort((a, b) => b.wakeLossPct - a.wakeLossPct);

  return (
    <ChartCard title="Wake loss of each turbine" hint="The farm from above, north up. Darker turbines lose more. Click one to see its year.">
      <div ref={ref}>
        <svg width={width} height={H} className="block bg-paper-50" role="img" aria-label={`Wake loss from ${low.toFixed(1)}% to ${high.toFixed(1)}%. The table below lists every turbine.`} {...hoverEnd(() => setAt(null))}>
          {perTurbine.map((p) => {
            const t = high - low < 0.05 ? 0 : (p.wakeLossPct - low) / (high - low);
            const on = p.id === selectedId;
            return (
              <g key={p.id} transform={`translate(${width / 2 + (p.x - (x0 + x1) / 2) * scale},${H / 2 - (p.y - (y0 + y1) / 2) * scale})`} className="cursor-pointer" onClick={() => onSelect(p.id)} onPointerEnter={() => setAt(p.id)} onPointerDown={() => setAt(p.id)}>
                <circle r={Math.max(r, Math.min(22, gap / 2))} fill="transparent" />
                <circle r={r} fill={`rgb(${color(t).join(",")})`} stroke={on || at === p.id ? INK.strong : "#fff"} strokeWidth={on ? 3 : 1.5} />
                {r >= 8 && (
                  <text dy="0.35em" textAnchor="middle" fontSize={Math.min(11, r)} fontWeight={600} fill={t < 0.3 ? INK.strong : "#fff"} pointerEvents="none">
                    {p.id}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <div className="mt-2 flex items-center gap-2 font-mono text-[10px] text-ink-600">
        {`${low.toFixed(1)}%`}
        <span className="h-2 w-24" style={{ background: `linear-gradient(to right, ${LOSS_RAMP.join(",")})` }} />
        {`${high.toFixed(1)}%`}
      </div>
      <Readout>
        {shown
          ? `Turbine ${shown.id} makes ${energyText(shown.aepGwh * 1000)} a year and loses ${shown.wakeLossPct.toFixed(1)}% to wakes.`
          : `Turbine ${ordered[0].id} loses the most, ${ordered[0].wakeLossPct.toFixed(1)}%.`}
      </Readout>
      <details className="text-xs">
        <summary className="cursor-pointer text-blueprint-600">All turbines as a table</summary>
        <div className="mt-2 max-h-64 overflow-auto">
          <table className="w-full text-left text-ink-700">
            <thead className="sticky top-0 bg-card text-ink-600">
              <tr>
                {["Turbine", "Energy a year", "Wake loss"].map((name) => (
                  <th key={name} scope="col" className="py-1 pr-3 font-medium">
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ordered.map((p) => (
                <tr key={p.id} className={p.id === selectedId ? "bg-wind-50" : undefined}>
                  <td className="py-1 pr-3">
                    <button type="button" onClick={() => onSelect(p.id)} className="text-blueprint-600 underline underline-offset-2">{`Turbine ${p.id}`}</button>
                  </td>
                  <td className="py-1 pr-3 font-mono">{energyText(p.aepGwh * 1000)}</td>
                  <td className="py-1 font-mono">{`${p.wakeLossPct.toFixed(1)}%`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </ChartCard>
  );
}
