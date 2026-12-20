"use client";

import { ArrowUp } from "lucide-react";
import { ChartCard, HAND, Readout } from "@/components/charts/chartKit";
import { GridHeatmap } from "@/components/charts/GridHeatmap";
import { directionName } from "@/lib/siteInsight";
import type { LayoutPoint, TurbineSelection } from "@/lib/types";
import { useFlowMap } from "@/lib/useFlowMap";

export type FarmCase = { location: { lat: number; lon: number }; years: number; ti: number; atSea: boolean; turbine: TurbineSelection; layout: LayoutPoint[]; wakeModel: string };

/** Wind speed across the farm for one wind speed and direction. */
export function WakeMap({ farm, ws, wd, onWs, onWd, selectedId, onSelect }: { farm: FarmCase; ws: number; wd: number; onWs: (v: number) => void; onWd: (v: number) => void; selectedId: number | null; onSelect: (id: number) => void }) {
  const { flowMap, loading, error } = useFlowMap({ ...farm, ws, wd });
  const kw = flowMap?.farmPowerKw ?? 0;
  const power = kw >= 1000 ? `${(kw / 1000).toFixed(1)} MW` : `${kw.toFixed(0)} kW`;
  return (
    <ChartCard title="Wakes in one wind" hint="Wind speed at hub height across the farm. Lighter streaks are the slower air behind each turbine.">
      <div className="mb-3 grid grid-cols-1 gap-x-6 gap-y-2 text-xs text-ink-600 sm:grid-cols-2">
        <label>
          <span className="flex items-center justify-between">
            Wind from
            <span className="flex items-center gap-1 font-mono text-ink-900">
              {/* The arrow points the way the air moves. */}
              <ArrowUp aria-hidden className="size-4" style={{ transform: `rotate(${wd + 180}deg)`, color: HAND }} />
              {`${wd}° ${directionName(wd)}`}
            </span>
          </span>
          <input type="range" min={0} max={355} step={5} value={wd} onChange={(e) => onWd(Number(e.target.value))} className="w-full accent-wind-700" />
        </label>
        <label>
          <span className="flex items-center justify-between">
            Wind speed
            <span className="font-mono text-ink-900">{`${ws.toFixed(1)} m/s`}</span>
          </span>
          <input type="range" min={3} max={25} step={0.5} value={ws} onChange={(e) => onWs(Number(e.target.value))} className="w-full accent-wind-700" />
        </label>
      </div>
      {error && <p className="text-xs text-negative">{error}</p>}
      {flowMap ? (
        <div className={loading ? "opacity-60" : undefined}>
          <GridHeatmap
            data={flowMap.wsEff}
            xValues={flowMap.xGrid}
            yValues={flowMap.yGrid}
            xLabel="East [m]"
            yLabel="North [m]"
            valueLabel="Wind speed"
            valueUnit="m/s"
            yInverted
            height={300}
            markers={flowMap.turbines.map((t) => ({ id: t.id, x: t.x, y: t.y, highlighted: t.id === selectedId }))}
            onMarkerClick={onSelect}
          />
        </div>
      ) : (
        !error && <div className="flex h-[300px] items-center justify-center bg-paper-50 text-xs text-ink-600">Working out the wakes…</div>
      )}
      <Readout>{flowMap && `In this wind the farm makes ${power}${flowMap.turbines.length > 1 ? ` and loses ${flowMap.wakeLossPct.toFixed(1)}% to wakes` : ""}.`}</Readout>
    </ChartCard>
  );
}
