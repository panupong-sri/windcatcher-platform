"use client";

import { useEffect, useRef, useState } from "react";
import { Scene, type SceneTurbine, type WakeDisplay } from "@/components/threed";
import { SceneControls } from "@/components/threed/SceneControls";
import { ThreeErrorBoundary } from "@/components/threed/ThreeErrorBoundary";
import type { ViewPreset } from "@/components/threed/CameraRig";
import { displayMaxDeficit } from "@/components/threed/volumeGpu";
import { useFlowVolume } from "@/lib/useFlowVolume";
import type { TurbineDetail } from "@/lib/store";
import type { LayoutPoint, Location, TurbineSelection, WindResource } from "@/lib/types";

type Props = {
  location: Location;
  years: number;
  ti: number;
  atSea: boolean;
  turbine: TurbineSelection;
  turbineDetail: TurbineDetail;
  layout: LayoutPoint[];
  wakeModel: string;
  /** Wind at the site, from the farm simulation. */
  resource: WindResource;
};

/** The site's mean speed and most common direction, on the sliders' steps. */
function startWind({ meanWindSpeed, sectors }: WindResource) {
  const main = sectors.reduce((best, s) => (s.freqPct > best.freqPct ? s : best), sectors[0]);
  return {
    ws: Math.min(25, Math.max(3, Math.round(meanWindSpeed * 2) / 2)),
    wd: (Math.round(main.dirDeg / 5) * 5) % 360,
  };
}

/** 3D wakes of the simulated farm. Loads when it comes near the screen, and
 * stops drawing while it is out of view. */
export function FarmView3D(props: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!box.current) return;
    const watch = new IntersectionObserver(
      ([entry]) => {
        setNear(entry.isIntersecting);
        if (entry.isIntersecting) setLoaded(true);
      },
      { rootMargin: "200px" },
    );
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);

  return <div ref={box}>{loaded ? <WakeScene {...props} active={near} /> : <div className="h-[64vh] min-h-[520px] border border-paper-200 bg-paper-50" />}</div>;
}

function WakeScene({ location, years, ti, atSea, turbine, turbineDetail, layout, wakeModel, resource, active }: Props & { active: boolean }) {
  const wheelZoom = useRef(false);
  const [ws, setWs] = useState(() => startWind(resource).ws);
  const [wd, setWd] = useState(() => startWind(resource).wd);
  const [display, setDisplay] = useState<WakeDisplay>({ volume: true, streaks: true, hubPlane: false, windSection: false });
  const [threshold, setThreshold] = useState(0.05);
  const [density, setDensity] = useState(1);
  const [spinning, setSpinning] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [view, setView] = useState<{ preset: ViewPreset; nonce: number }>({ preset: "overview", nonce: 0 });

  const { volume, loading, error } = useFlowVolume({
    location,
    years,
    ti,
    atSea,
    turbine,
    layout,
    wakeModel,
    ws,
    wd,
  });

  // Per-turbine effective wind + power come straight from PyWake's
  // simulation result (not sampled off the grid), so they're exact. Guard
  // on length in case the layout changed while a volume was in flight.
  const volumeTurbines = volume && volume.turbines.length === layout.length ? volume.turbines : null;
  const sceneTurbines: SceneTurbine[] = layout.map((p, i) => ({
    id: i,
    x: p.x,
    y: p.y,
    wsMs: volumeTurbines?.[i].wsEff ?? ws,
    powerKw: volumeTurbines?.[i].powerKw ?? null,
  }));

  const selected =
    selectedId !== null && sceneTurbines[selectedId]
      ? {
          id: selectedId,
          wsMs: sceneTurbines[selectedId].wsMs,
          powerKw: sceneTurbines[selectedId].powerKw,
          deficitPct: volume ? 100 * (1 - sceneTurbines[selectedId].wsMs / volume.ws) : 0,
        }
      : null;

  const farmReadout = volumeTurbines
    ? {
        powerMw: volume!.farmPowerKw / 1000,
        freeMw: (volume!.freePowerKw * layout.length) / 1000,
        wakeLossPct: volume!.wakeLossPct,
        count: layout.length,
      }
    : null;

  return (
    <div className="space-y-3">
      <div className="relative h-[64vh] min-h-[520px] overflow-hidden border border-paper-200 bg-paper-50">
        {/* The page keeps the mouse wheel until the visitor clicks the scene. */}
        <div
          className="h-full"
          onPointerDownCapture={() => {
            wheelZoom.current = true;
          }}
          onPointerLeave={() => {
            wheelZoom.current = false;
          }}
          onWheelCapture={(e) => {
            if (!wheelZoom.current) e.stopPropagation();
          }}
        >
          <ThreeErrorBoundary>
            <Scene
              turbines={sceneTurbines}
              hubHeightM={turbineDetail.spec.hubHeightM}
              rotorDiameterM={turbineDetail.spec.rotorDiameterM}
              cutInMs={turbineDetail.spec.cutInMs}
              wdDeg={wd}
              ambientWsMs={ws}
              selectedId={selectedId}
              onSelectTurbine={setSelectedId}
              volume={volume}
              display={display}
              threshold={threshold}
              density={density}
              spinning={spinning}
              view={view}
              active={active}
            />
          </ThreeErrorBoundary>
        </div>
        <SceneControls
          ws={ws}
          onWsChange={setWs}
          wd={wd}
          onWdChange={setWd}
          display={display}
          onToggleDisplay={(key) => setDisplay((d) => ({ ...d, [key]: !d[key] }))}
          threshold={threshold}
          onThresholdChange={setThreshold}
          density={density}
          onDensityChange={setDensity}
          spinning={spinning}
          onToggleSpinning={() => setSpinning((v) => !v)}
          onViewPreset={(preset) => setView((v) => ({ preset, nonce: v.nonce + 1 }))}
          loading={loading}
          error={error}
          legendMinWs={volume ? volume.ws * (1 - displayMaxDeficit(volume)) : null}
          farm={farmReadout}
          selected={selected}
        />
        {!volume && loading && (
          <div className="pointer-events-none absolute inset-x-0 bottom-16 flex justify-center">
            <span className="border border-paper-200 bg-white/90 px-3 py-1.5 font-mono text-[11px] text-ink-600 shadow-draft">
              Computing 3D wake field with PyWake…
            </span>
          </div>
        )}
      </div>
      <p className="text-xs text-ink-500">
        The wake is a true 3D field: PyWake evaluates effective wind speed on a ~128×128×32 grid around the farm for the
        chosen speed and direction, and the browser raymarches it on the GPU. Flow streaks, the hub-height plane and the
        along-wind section are all sampled from that same volume, so every view shows the same physics as the 2D wake
        map in Step 5.
      </p>
    </div>
  );
}
