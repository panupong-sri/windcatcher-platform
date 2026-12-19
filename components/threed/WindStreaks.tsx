"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { sampleRatio, type FlowVolume } from "@/lib/flowVolume";
import { WAKE_RAMP } from "@/lib/colorRamp";
import { displayMaxDeficit } from "./volumeGpu";

const FREE_COLOR = new THREE.Color("#ffffff");
const WAKE_COLOR = new THREE.Color(WAKE_RAMP[WAKE_RAMP.length - 1]);
/** Seconds for a free-stream tracer to cross the farm — visual time-lapse. */
const CROSSING_SECONDS = 14;

function makeParticles(count: number) {
  return {
    x: new Float32Array(count),
    y: new Float32Array(count),
    h: new Float32Array(count),
    age: new Float32Array(count),
    life: new Float32Array(count).fill(-1), // < 0 = needs spawning
  };
}

/** Tracer streaks advected through the 3D wake field: each particle moves
 * downwind at its *local* effective speed (trilinear lookup in the same
 * volume the GPU renders), so tracers visibly decelerate and darken as they
 * pass through a wake. PyWake's engineering models don't deflect flow
 * sideways, so motion is purely along the wind direction. */
export function WindStreaks({
  volume,
  wdDeg,
  hubHeightM,
  rotorDiameterM,
  count = 3200,
}: {
  volume: FlowVolume;
  wdDeg: number;
  hubHeightM: number;
  rotorDiameterM: number;
  count?: number;
}) {
  const volumeRef = useRef(volume);
  const paramsRef = useRef({ wdDeg, hubHeightM, rotorDiameterM });
  useEffect(() => {
    volumeRef.current = volume;
    paramsRef.current = { wdDeg, hubHeightM, rotorDiameterM };
  }, [volume, wdDeg, hubHeightM, rotorDiameterM]);

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(count * 2 * 4), 4).setUsage(THREE.DynamicDrawUsage));
    return geo;
  }, [count]);
  const material = useMemo(() => new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }), []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);

  // Particle state lives in a ref and is only touched inside useFrame.
  const lineRef = useRef<THREE.LineSegments>(null);
  const simRef = useRef<ReturnType<typeof makeParticles> | null>(null);

  useFrame((_, delta) => {
    const line = lineRef.current;
    if (!line) return;
    if (!simRef.current || simRef.current.x.length !== count) simRef.current = makeParticles(count);
    const vol = volumeRef.current;
    const { wdDeg: wd, hubHeightM: hub, rotorDiameterM: d } = paramsRef.current;
    const dt = Math.min(delta, 0.05);
    const spanX = vol.xMax - vol.xMin;
    const spanY = vol.yMax - vol.yMin;
    const visSpeed = Math.max(spanX, spanY) / CROSSING_SECONDS; // free-stream visual m/s
    const rad = (wd * Math.PI) / 180;
    const dx = -Math.sin(rad); // downwind, layout space (matches windAngle.ts)
    const dy = -Math.cos(rad);
    const tail = Math.max(spanX, spanY) * 0.04;
    const hLo = Math.max(3, hub - d * 0.85);
    const hHi = Math.min(vol.zMax, hub + d * 0.85);
    const defScale = 1 / displayMaxDeficit(vol);

    const { x, y, h, age, life } = simRef.current;
    const pos = line.geometry.attributes.position.array as Float32Array;
    const col = line.geometry.attributes.color.array as Float32Array;

    for (let i = 0; i < count; i++) {
      if (life[i] < 0 || age[i] > life[i] || x[i] < vol.xMin || x[i] > vol.xMax || y[i] < vol.yMin || y[i] > vol.yMax) {
        x[i] = vol.xMin + Math.random() * spanX;
        y[i] = vol.yMin + Math.random() * spanY;
        h[i] = hLo + Math.random() * (hHi - hLo);
        age[i] = 0;
        life[i] = 3 + Math.random() * 5;
      }
      const r = sampleRatio(vol, x[i], y[i], h[i]);
      const step = r * visSpeed * dt;
      x[i] += dx * step;
      y[i] += dy * step;
      age[i] += dt;

      const fade = Math.sin(Math.PI * Math.min(1, age[i] / life[i]));
      const k = Math.min(1, (1 - r) * defScale);
      const cr = FREE_COLOR.r + (WAKE_COLOR.r - FREE_COLOR.r) * k;
      const cg = FREE_COLOR.g + (WAKE_COLOR.g - FREE_COLOR.g) * k;
      const cb = FREE_COLOR.b + (WAKE_COLOR.b - FREE_COLOR.b) * k;
      const alpha = fade * (0.85 + 0.15 * k);
      const len = tail * (0.35 + 0.65 * r);

      // World: (x, h, -y). Head, then tail trailing upwind.
      const o = i * 6;
      pos[o] = x[i];
      pos[o + 1] = h[i];
      pos[o + 2] = -y[i];
      pos[o + 3] = x[i] - dx * len;
      pos[o + 4] = h[i];
      pos[o + 5] = -(y[i] - dy * len);
      const c = i * 8;
      col[c] = cr;
      col[c + 1] = cg;
      col[c + 2] = cb;
      col[c + 3] = alpha;
      col[c + 4] = cr;
      col[c + 5] = cg;
      col[c + 6] = cb;
      col[c + 7] = 0;
    }
    line.geometry.attributes.position.needsUpdate = true;
    line.geometry.attributes.color.needsUpdate = true;
  });

  return <lineSegments ref={lineRef} geometry={geometry} material={material} frustumCulled={false} renderOrder={6} />;
}
