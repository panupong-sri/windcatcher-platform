"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { layoutToWorld } from "@/lib/windAngle";
import type { FlowVolume } from "@/lib/flowVolume";
import { VOLUME_SAMPLE_GLSL, displayMaxDeficit, volumeUniformValues } from "./volumeGpu";

export const MAX_OCCLUDERS = 64;
const MAX_STEPS = 128;

const vertexShader = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const fragmentShader = /* glsl */ `
  precision highp float;
  ${VOLUME_SAMPLE_GLSL}
  uniform sampler2D uRamp;
  uniform vec3 uBoxMin;
  uniform vec3 uBoxMax;
  uniform float uThreshold;
  uniform float uDefScale;
  uniform float uDensity;
  uniform float uMinStep;
  uniform vec4 uTowers[${MAX_OCCLUDERS}]; // (worldX, worldZ, radius, hubHeight)
  uniform int uTowerCount;
  uniform float uNacelleR;
  varying vec3 vWorld;

  vec2 hitBox(vec3 ro, vec3 rd) {
    vec3 inv = 1.0 / rd;
    vec3 t0 = (uBoxMin - ro) * inv;
    vec3 t1 = (uBoxMax - ro) * inv;
    vec3 tmin = min(t0, t1);
    vec3 tmax = max(t0, t1);
    return vec2(max(max(tmin.x, tmin.y), tmin.z), min(min(tmax.x, tmax.y), tmax.z));
  }

  // The volume is drawn without depth testing (the ground is its floor, so
  // back faces would z-fight with it). Turbines inside the box are handled
  // analytically instead: the ray stops at the first tower or nacelle.
  float occluderHit(vec3 ro, vec3 rd, float tEnd) {
    for (int i = 0; i < ${MAX_OCCLUDERS}; i++) {
      if (i >= uTowerCount) break;
      vec4 tw = uTowers[i];
      vec2 o = ro.xz - tw.xy;
      float a = dot(rd.xz, rd.xz);
      float b = dot(o, rd.xz);
      float c = dot(o, o) - tw.z * tw.z;
      float disc = b * b - a * c;
      if (disc > 0.0 && a > 1e-8) {
        float t = (-b - sqrt(disc)) / a;
        float y = ro.y + rd.y * t;
        if (t > 0.0 && t < tEnd && y >= 0.0 && y <= tw.w) tEnd = t;
      }
      vec3 oc = ro - vec3(tw.x, tw.w, tw.y);
      float bs = dot(oc, rd);
      float cs = dot(oc, oc) - uNacelleR * uNacelleR;
      float ds = bs * bs - cs;
      if (ds > 0.0) {
        float t = -bs - sqrt(ds);
        if (t > 0.0 && t < tEnd) tEnd = t;
      }
    }
    return tEnd;
  }

  void main() {
    vec3 ro = cameraPosition;
    vec3 rd = normalize(vWorld - ro);
    rd = mix(rd, vec3(1e-6), step(abs(rd), vec3(1e-6)));
    vec2 hit = hitBox(ro, rd);
    float tStart = max(hit.x, 0.0);
    float tEnd = occluderHit(ro, rd, hit.y);
    if (tEnd <= tStart) discard;

    float dt = max((tEnd - tStart) / float(${MAX_STEPS}), uMinStep);
    // Per-pixel jitter trades banding for fine noise that reads as haze.
    float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    float t = tStart + dt * jitter;

    vec4 acc = vec4(0.0);
    for (int i = 0; i < ${MAX_STEPS}; i++) {
      if (t > tEnd) break;
      vec3 p = ro + rd * t;
      float def = 1.0 - sampleRatio(volumeCoord(p));
      float x = clamp(def * uDefScale, 0.0, 1.0);
      float dens = smoothstep(uThreshold, uThreshold + 0.1, def) * (0.3 + 0.7 * x);
      if (dens > 0.001) {
        vec3 col = texture2D(uRamp, vec2(x, 0.5)).rgb;
        // Cheap "sky light": wake tops a touch brighter than their undersides.
        col *= 0.82 + 0.28 * clamp(p.y / uBoxMax.y, 0.0, 1.0);
        float a = 1.0 - exp(-dens * uDensity * dt);
        acc.rgb += (1.0 - acc.a) * a * col;
        acc.a += (1.0 - acc.a) * a;
        if (acc.a > 0.97) break;
      }
      t += dt;
    }
    if (acc.a < 0.004) discard;
    gl_FragColor = vec4(acc.rgb / acc.a, acc.a);
    #include <colorspace_fragment>
  }
`;

/** Volumetric wake: a GPU raymarch through the full PyWake 3D field. Every
 * pixel integrates wake deficit along its view ray, so wakes read as real
 * 3D plumes from any angle — no fixed slice planes. */
export function WakeVolume({
  volume,
  texture,
  ramp,
  threshold,
  density,
  occluders,
  nacelleRadius,
}: {
  volume: FlowVolume;
  texture: THREE.Data3DTexture;
  ramp: THREE.Texture;
  /** Minimum velocity deficit (0..1) that renders at all. */
  threshold: number;
  /** User opacity multiplier (1 = default). */
  density: number;
  occluders: { x: number; y: number; radius: number; height: number }[];
  nacelleRadius: number;
}) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        side: THREE.BackSide,
        uniforms: {
          uVolume: { value: null },
          uRamp: { value: null },
          uLayoutMin: { value: new THREE.Vector3() },
          uLayoutSize: { value: new THREE.Vector3(1, 1, 1) },
          uDims: { value: new THREE.Vector3(2, 2, 2) },
          uBoxMin: { value: new THREE.Vector3() },
          uBoxMax: { value: new THREE.Vector3() },
          uThreshold: { value: 0.05 },
          uDefScale: { value: 2 },
          uDensity: { value: 0.012 },
          uMinStep: { value: 2 },
          uTowers: { value: Array.from({ length: MAX_OCCLUDERS }, () => new THREE.Vector4()) },
          uTowerCount: { value: 0 },
          uNacelleR: { value: 2 },
        },
      }),
    []
  );
  useEffect(() => () => material.dispose(), [material]);
  const meshRef = useRef<THREE.Mesh>(null);

  const [wxMin, wzMin] = [volume.xMin, -volume.yMax];
  const [wxMax, wzMax] = [volume.xMax, -volume.yMin];
  const size: [number, number, number] = [wxMax - wxMin, volume.zMax, wzMax - wzMin];
  const center: [number, number, number] = [(wxMin + wxMax) / 2, volume.zMax / 2, (wzMin + wzMax) / 2];

  useLayoutEffect(() => {
    const mat = meshRef.current?.material as THREE.ShaderMaterial | undefined;
    if (!mat) return;
    const u = mat.uniforms;
    const vu = volumeUniformValues(volume);
    u.uVolume.value = texture;
    u.uRamp.value = ramp;
    u.uLayoutMin.value.copy(vu.uLayoutMin);
    u.uLayoutSize.value.copy(vu.uLayoutSize);
    u.uDims.value.copy(vu.uDims);
    u.uBoxMin.value.set(volume.xMin, 0, -volume.yMax);
    u.uBoxMax.value.set(volume.xMax, volume.zMax, -volume.yMin);
    u.uThreshold.value = threshold;
    u.uDefScale.value = 1 / displayMaxDeficit(volume);
    // ~0.6 opacity through a rotor-sized wake core at full deficit.
    u.uDensity.value = (0.9 / Math.max(40, volume.zMax * 0.5)) * density;
    u.uMinStep.value = Math.min((volume.xMax - volume.xMin) / volume.nx, volume.zMax / volume.nz) * 0.6;
    const count = Math.min(MAX_OCCLUDERS, occluders.length);
    const towers = u.uTowers.value as THREE.Vector4[];
    for (let i = 0; i < count; i++) {
      const o = occluders[i];
      const [wx, wz] = layoutToWorld(o.x, o.y);
      towers[i].set(wx, wz, o.radius, o.height);
    }
    u.uTowerCount.value = count;
    u.uNacelleR.value = nacelleRadius;
  }, [material, volume, texture, ramp, threshold, density, occluders, nacelleRadius]);

  return (
    <mesh ref={meshRef} position={center} material={material} renderOrder={10} frustumCulled={false}>
      <boxGeometry args={size} />
    </mesh>
  );
}
