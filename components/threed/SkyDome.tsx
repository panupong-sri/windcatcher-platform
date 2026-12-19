"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";

export const HORIZON_COLOR = "#dfe7ee";
const ZENITH_COLOR = "#a9c3dc";

/** Procedural gradient sky — no HDRI/texture fetch (see ThreeErrorBoundary
 * for why external environment assets are banned from this scene). Its
 * horizon color matches the scene fog so the ground dissolves into it. */
export function SkyDome({ radius }: { radius: number }) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uHorizon: { value: new THREE.Color(HORIZON_COLOR) },
          uZenith: { value: new THREE.Color(ZENITH_COLOR) },
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            gl_Position = p.xyww;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uHorizon;
          uniform vec3 uZenith;
          varying vec3 vDir;
          void main() {
            float h = clamp(vDir.y, 0.0, 1.0);
            gl_FragColor = vec4(mix(uHorizon, uZenith, pow(h, 0.55)), 1.0);
            #include <colorspace_fragment>
          }
        `,
      }),
    []
  );
  useEffect(() => () => material.dispose(), [material]);

  return (
    <mesh material={material} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[radius, 32, 16]} />
    </mesh>
  );
}
