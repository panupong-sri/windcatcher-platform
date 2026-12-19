"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { FlowVolume } from "@/lib/flowVolume";
import { VOLUME_SAMPLE_GLSL, displayMaxDeficit, volumeUniformValues } from "./volumeGpu";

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
  uniform float uDefScale;
  uniform float uOpacity;
  varying vec3 vWorld;

  void main() {
    vec3 t = volumeCoord(vWorld);
    if (any(lessThan(t, vec3(0.0))) || any(greaterThan(t, vec3(1.0)))) discard;
    float def = 1.0 - sampleRatio(t);
    float x = clamp(def * uDefScale, 0.0, 1.0);
    vec3 col = texture2D(uRamp, vec2(x, 0.5)).rgb;

    // Iso-deficit contour every 10% — crisp at any zoom via fwidth.
    float c = def * 10.0;
    float w = fwidth(c);
    float line = 1.0 - smoothstep(0.0, 1.5 * w, abs(fract(c + 0.5) - 0.5));
    line *= step(0.05, def) * (1.0 - smoothstep(0.3, 0.8, w));
    col = mix(col, col * 0.55, line * 0.7);

    // Soft edge fade so the plane doesn't end on a hard rectangle.
    vec2 e = min(t.xy, 1.0 - t.xy);
    float edge = smoothstep(0.0, 0.04, min(e.x, e.y)) * smoothstep(0.0, 0.08, 1.0 - t.z);
    float alpha = uOpacity * mix(0.28, 0.92, smoothstep(0.0, 0.5, x)) * edge;
    gl_FragColor = vec4(col, max(alpha, line * 0.6 * edge));
    #include <colorspace_fragment>
  }
`;

/** A cut plane through the 3D wake field, textured by sampling the same
 * volume texture as the raymarcher (no extra backend call). Used for the
 * hub-height plan section and the along-wind vertical section. */
export function WakeSection({
  volume,
  texture,
  ramp,
  position,
  rotation,
  size,
  opacity = 1,
}: {
  volume: FlowVolume;
  texture: THREE.Data3DTexture;
  ramp: THREE.Texture;
  position: [number, number, number];
  rotation: [number, number, number];
  size: [number, number];
  opacity?: number;
}) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uVolume: { value: null },
          uRamp: { value: null },
          uLayoutMin: { value: new THREE.Vector3() },
          uLayoutSize: { value: new THREE.Vector3(1, 1, 1) },
          uDims: { value: new THREE.Vector3(2, 2, 2) },
          uDefScale: { value: 2 },
          uOpacity: { value: 1 },
        },
      }),
    []
  );
  useEffect(() => () => material.dispose(), [material]);
  const meshRef = useRef<THREE.Mesh>(null);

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
    u.uDefScale.value = 1 / displayMaxDeficit(volume);
    u.uOpacity.value = opacity;
  }, [material, volume, texture, ramp, opacity]);

  return (
    <mesh ref={meshRef} position={position} rotation={rotation} material={material} renderOrder={5}>
      <planeGeometry args={size} />
    </mesh>
  );
}
