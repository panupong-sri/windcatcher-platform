"use client";

import { useEffect, useMemo, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { Grid, Html, PerformanceMonitor } from "@react-three/drei";
import * as THREE from "three";
import { TurbineModel } from "./TurbineModel";
import { WakeVolume } from "./WakeVolume";
import { WakeSection } from "./WakeSection";
import { WindStreaks } from "./WindStreaks";
import { SkyDome, HORIZON_COLOR } from "./SkyDome";
import { Compass } from "./Compass";
import { CameraRig, type ViewPreset } from "./CameraRig";
import { useTurbineAssets } from "./turbineAssets";
import { useRampTexture, useVolumeTexture } from "./volumeGpu";
import { layoutToWorld, downwindDirectionVector } from "@/lib/windAngle";
import type { FlowVolume } from "@/lib/flowVolume";

export type SceneTurbine = { id: number; x: number; y: number; wsMs: number; powerKw: number | null };

export type WakeDisplay = {
  volume: boolean;
  streaks: boolean;
  hubPlane: boolean;
  windSection: boolean;
};

const GROUND_COLOR = "#a7b7bf";
const SELECT_COLOR = "#0e6e66";

export function Scene({
  turbines,
  hubHeightM,
  rotorDiameterM,
  cutInMs,
  wdDeg,
  ambientWsMs,
  selectedId,
  onSelectTurbine,
  volume,
  display,
  threshold,
  density,
  spinning,
  view,
  active,
}: {
  turbines: SceneTurbine[];
  hubHeightM: number;
  rotorDiameterM: number;
  cutInMs: number;
  wdDeg: number;
  ambientWsMs: number;
  selectedId: number | null;
  onSelectTurbine: (id: number | null) => void;
  volume: FlowVolume | null;
  display: WakeDisplay;
  threshold: number;
  density: number;
  spinning: boolean;
  view: { preset: ViewPreset; nonce: number };
  /** False stops drawing, for example while the scene is off screen. */
  active: boolean;
}) {
  const [dpr, setDpr] = useState(1.5);
  const [hoverId, setHoverId] = useState<number | null>(null);
  const assets = useTurbineAssets(hubHeightM, rotorDiameterM);
  const volumeTexture = useVolumeTexture(volume);
  const rampTexture = useRampTexture();

  useEffect(() => {
    document.body.style.cursor = hoverId !== null ? "pointer" : "";
    return () => {
      document.body.style.cursor = "";
    };
  }, [hoverId]);

  const { boundsRadius, centerX, centerZ } = useMemo(() => {
    if (turbines.length === 0) return { boundsRadius: 500, centerX: 0, centerZ: 0 };
    const world = turbines.map((t) => layoutToWorld(t.x, t.y));
    const xs = world.map((p) => p[0]);
    const zs = world.map((p) => p[1]);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minZ = Math.min(...zs);
    const maxZ = Math.max(...zs);
    const r = Math.max(maxX - minX, maxZ - minZ, rotorDiameterM * 4) / 2 + rotorDiameterM * 2;
    return { boundsRadius: r, centerX: (minX + maxX) / 2, centerZ: (minZ + maxZ) / 2 };
  }, [turbines, rotorDiameterM]);

  const camDist = boundsRadius * 2.1 + hubHeightM;
  // Memoised: R3F rebuilds the camera whenever this object's contents change.
  const cameraOptions = useMemo(
    () => ({ fov: 40, near: 1, far: camDist * 30, position: [centerX + camDist * 0.62, camDist * 0.5, centerZ + camDist * 0.62] as [number, number, number] }),
    [camDist, centerX, centerZ]
  );
  const compassRadius = boundsRadius * 1.35;

  // Sun: a real target object so the shadow frustum centres on the farm.
  const sunTarget = useMemo(() => new THREE.Object3D(), []);
  const sunPos: [number, number, number] = [centerX + boundsRadius * 0.9, boundsRadius * 1.6, centerZ + boundsRadius * 0.5];

  const occluders = useMemo(
    () => turbines.map((t) => ({ x: t.x, y: t.y, radius: assets.towerBaseR * 0.8, height: hubHeightM })),
    [turbines, assets.towerBaseR, hubHeightM]
  );

  const selectedTurbine = turbines.find((t) => t.id === selectedId) ?? null;
  // The along-wind section always cuts through a real turbine row — a plane
  // through the box centre can fall between rows and show nothing.
  const sectionTurbine = selectedTurbine ?? turbines[0] ?? null;
  const windSection = useMemo(() => {
    if (!volume) return null;
    const [dx, dz] = downwindDirectionVector(wdDeg);
    const boxC: [number, number] = [(volume.xMin + volume.xMax) / 2, -(volume.yMin + volume.yMax) / 2];
    const through = sectionTurbine ? layoutToWorld(sectionTurbine.x, sectionTurbine.y) : boxC;
    const along = (boxC[0] - through[0]) * dx + (boxC[1] - through[1]) * dz;
    const width = Math.hypot(volume.xMax - volume.xMin, volume.yMax - volume.yMin);
    return {
      position: [through[0] + dx * along, volume.zMax / 2, through[1] + dz * along] as [number, number, number],
      rotation: [0, Math.atan2(-dz, dx), 0] as [number, number, number],
      size: [width, volume.zMax] as [number, number],
    };
  }, [volume, wdDeg, sectionTurbine]);

  const labelTurbine = turbines.find((t) => t.id === (hoverId ?? selectedId)) ?? null;

  return (
    <Canvas
      className="scene-touch"
      shadows
      frameloop={active ? "always" : "never"}
      dpr={dpr}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      camera={cameraOptions}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.NeutralToneMapping;
        gl.toneMappingExposure = 1.05;
      }}
      onPointerMissed={() => onSelectTurbine(null)}
    >
      <PerformanceMonitor
        onDecline={() => setDpr(1)}
        onIncline={() => setDpr(Math.min(2, typeof window !== "undefined" ? window.devicePixelRatio : 1.5))}
      />
      <fog attach="fog" args={[HORIZON_COLOR, camDist * 1.6, camDist * 9]} />
      <SkyDome radius={camDist * 20} />

      {/* Plain three.js lights only — no drei <Environment>, which fetches an
          HDRI from an external CDN at runtime and silently crashes the whole
          Canvas if that fetch fails or is blocked. */}
      <hemisphereLight args={["#e4edf5", "#8e9ba3", 1.1]} />
      <primitive object={sunTarget} position={[centerX, 0, centerZ]} />
      <directionalLight
        position={sunPos}
        target={sunTarget}
        color="#fff5e8"
        intensity={2.4}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.6}
        shadow-camera-left={-boundsRadius * 1.3}
        shadow-camera-right={boundsRadius * 1.3}
        shadow-camera-top={boundsRadius * 1.3}
        shadow-camera-bottom={-boundsRadius * 1.3}
        shadow-camera-near={1}
        shadow-camera-far={boundsRadius * 5}
      />
      <directionalLight position={[centerX - boundsRadius, boundsRadius * 0.6, centerZ - boundsRadius]} intensity={0.45} color="#dfe8f2" />

      <mesh position={[centerX, -0.05, centerZ]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[camDist * 12, 64]} />
        <meshStandardMaterial color={GROUND_COLOR} roughness={0.95} />
      </mesh>
      <Grid
        position={[centerX, 0.02, centerZ]}
        args={[10, 10]}
        infiniteGrid
        cellSize={Math.max(20, rotorDiameterM / 2)}
        cellThickness={0.6}
        cellColor="#9aabb4"
        sectionSize={Math.max(100, rotorDiameterM * 2)}
        sectionThickness={1}
        sectionColor="#8b9ea9"
        fadeDistance={camDist * 2.2}
        fadeStrength={1.5}
      />
      <Compass center={[centerX, centerZ]} radius={compassRadius} wdDeg={wdDeg} wsMs={ambientWsMs} />

      {turbines.map((t) => {
        const [wx, wz] = layoutToWorld(t.x, t.y);
        return (
          <TurbineModel
            key={t.id}
            assets={assets}
            position={[wx, 0, wz]}
            hubHeightM={hubHeightM}
            wdDeg={wdDeg}
            wsMs={t.wsMs}
            cutInMs={cutInMs}
            spinning={spinning}
            phase={(t.id * 2.399) % (Math.PI * 2)}
            onSelect={() => onSelectTurbine(t.id)}
            onHover={(h) => setHoverId((cur) => (h ? t.id : cur === t.id ? null : cur))}
          />
        );
      })}

      {selectedTurbine && (
        <mesh position={[layoutToWorld(selectedTurbine.x, selectedTurbine.y)[0], 0.3, layoutToWorld(selectedTurbine.x, selectedTurbine.y)[1]]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[rotorDiameterM * 0.32, rotorDiameterM * 0.38, 64]} />
          <meshBasicMaterial color={SELECT_COLOR} transparent opacity={0.85} depthWrite={false} />
        </mesh>
      )}

      {labelTurbine && (
        <Html
          position={[layoutToWorld(labelTurbine.x, labelTurbine.y)[0], hubHeightM + rotorDiameterM * 0.62, layoutToWorld(labelTurbine.x, labelTurbine.y)[1]]}
          center
          zIndexRange={[6, 0]}
        >
          <div className="pointer-events-none rounded-sm border border-paper-200 bg-white/92 px-2 py-1 font-mono text-[10px] leading-tight whitespace-nowrap text-ink-900 shadow-draft select-none">
            <div className="font-semibold text-wind-700">T{labelTurbine.id}</div>
            <div>{labelTurbine.wsMs.toFixed(1)} m/s</div>
            {labelTurbine.powerKw !== null && <div>{Math.round(labelTurbine.powerKw).toLocaleString()} kW</div>}
          </div>
        </Html>
      )}

      {volume && volumeTexture && display.hubPlane && (
        <WakeSection
          volume={volume}
          texture={volumeTexture}
          ramp={rampTexture}
          position={[(volume.xMin + volume.xMax) / 2, hubHeightM, -(volume.yMin + volume.yMax) / 2]}
          rotation={[-Math.PI / 2, 0, 0]}
          size={[volume.xMax - volume.xMin, volume.yMax - volume.yMin]}
          opacity={display.volume ? 0.75 : 1}
        />
      )}
      {volume && volumeTexture && display.windSection && windSection && (
        <WakeSection volume={volume} texture={volumeTexture} ramp={rampTexture} {...windSection} opacity={display.volume ? 0.8 : 1} />
      )}
      {volume && display.streaks && (
        <WindStreaks volume={volume} wdDeg={wdDeg} hubHeightM={hubHeightM} rotorDiameterM={rotorDiameterM} />
      )}
      {volume && volumeTexture && display.volume && (
        <WakeVolume
          volume={volume}
          texture={volumeTexture}
          ramp={rampTexture}
          threshold={threshold}
          density={density}
          occluders={occluders}
          nacelleRadius={assets.nacelleR * 1.3}
        />
      )}

      <CameraRig
        preset={view.preset}
        nonce={view.nonce}
        center={[centerX, centerZ]}
        radius={boundsRadius}
        hubHeightM={hubHeightM}
        rotorDiameterM={rotorDiameterM}
        wdDeg={wdDeg}
      />
    </Canvas>
  );
}
