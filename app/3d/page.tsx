"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { Scene, type SceneTurbine, type WakeDisplay } from "@/components/threed";
import { SceneControls } from "@/components/threed/SceneControls";
import { ThreeErrorBoundary } from "@/components/threed/ThreeErrorBoundary";
import type { ViewPreset } from "@/components/threed/CameraRig";
import { displayMaxDeficit } from "@/components/threed/volumeGpu";
import { useWindCatcherStore } from "@/lib/store";
import { useFlowVolume } from "@/lib/useFlowVolume";
import { generateGrid, DEFAULT_GRID_PARAMS } from "@/lib/layoutGrid";

export default function WindCatcher3DPage() {
  const { location, years, ti, turbineSelection, turbineDetail, farm, resource } = useWindCatcherStore();

  const usingDemoLayout = farm.layout.length === 0;
  const layout = useMemo(() => {
    if (farm.layout.length > 0) return farm.layout;
    if (!turbineDetail) return [];
    return generateGrid(DEFAULT_GRID_PARAMS, turbineDetail.spec.rotorDiameterM);
  }, [farm.layout, turbineDetail]);

  const prevailingWd = useMemo(() => {
    if (!resource) return 270;
    return resource.sectors.reduce((best, s) => (s.freqPct > best.freqPct ? s : best), resource.sectors[0]).dirDeg;
  }, [resource]);

  const [ws, setWs] = useState(resource?.meanWindSpeed ?? 9);
  const [wd, setWd] = useState(prevailingWd);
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
    turbine: turbineSelection,
    layout,
    wakeModel: farm.wakeModel,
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

  if (!turbineDetail) {
    return (
      <AnnotatedCard dashed className="flex h-64 flex-col items-center justify-center text-center">
        <AnnotationLabel className="mb-2 block">No turbine selected</AnnotationLabel>
        <p className="max-w-sm text-sm text-ink-600">
          Pick a turbine on the{" "}
          <Link href="/" className="text-wind-700 underline">
            Single Turbine
          </Link>{" "}
          page first — the 3D view reuses that selection.
        </p>
      </AnnotatedCard>
    );
  }

  if (!location) {
    return (
      <AnnotatedCard dashed className="flex h-64 flex-col items-center justify-center text-center">
        <AnnotationLabel className="mb-2 block">No site selected</AnnotationLabel>
        <p className="max-w-sm text-sm text-ink-600">Set a location on the Single Turbine or Wind Farm Design page first.</p>
      </AnnotatedCard>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <AnnotationLabel>3D wind farm showcase — {turbineDetail.label}</AnnotationLabel>
        {usingDemoLayout && (
          <span className="font-mono text-[11px] text-ink-500">
            Showing a demo 4×4 layout —{" "}
            <Link href="/farm" className="text-wind-700 underline">
              design your own farm
            </Link>{" "}
            to visualize it here.
          </span>
        )}
      </div>
      <div className="relative h-[72vh] min-h-[520px] overflow-hidden border border-paper-200 bg-paper-50">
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
          />
        </ThreeErrorBoundary>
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
        map on the Wind Farm Design page.
      </p>
    </div>
  );
}
