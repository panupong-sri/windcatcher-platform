"use client";

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { downwindDirectionVector } from "@/lib/windAngle";

const TOUCHES = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE };

/** Keeps the canvas from trapping a finger that scrolls the page. Give the
 * Canvas the class `scene-touch`: one finger turns the view sideways or scrolls
 * the page up and down, and two fingers zoom and turn it any way. */
function useTwoFingerGuard() {
  const canvas = useThree((s) => s.gl.domElement);
  useEffect(() => {
    const keep = (e: TouchEvent) => {
      if (e.touches.length > 1 && e.cancelable) e.preventDefault();
    };
    canvas.addEventListener("touchstart", keep, { passive: false });
    canvas.addEventListener("touchmove", keep, { passive: false });
    return () => {
      canvas.removeEventListener("touchstart", keep);
      canvas.removeEventListener("touchmove", keep);
    };
  }, [canvas]);
}

export type ViewPreset = "overview" | "top" | "side" | "downstream";

/** OrbitControls plus animated camera presets. Wind-relative presets are
 * computed from the wind direction at the moment they're requested:
 * "side" looks crosswind (best view of wake length and vertical spread),
 * "downstream" looks back upwind into the wakes. */
export function CameraRig({
  preset,
  nonce,
  center,
  radius,
  hubHeightM,
  rotorDiameterM,
  wdDeg,
}: {
  preset: ViewPreset;
  /** Bumped on every request so re-selecting the same preset re-animates. */
  nonce: number;
  center: [number, number];
  radius: number;
  hubHeightM: number;
  rotorDiameterM: number;
  wdDeg: number;
}) {
  useTwoFingerGuard();
  const controls = useRef<OrbitControlsImpl>(null);
  const camera = useThree((s) => s.camera);
  const anim = useRef<{ fromPos: THREE.Vector3; toPos: THREE.Vector3; fromTgt: THREE.Vector3; toTgt: THREE.Vector3; t: number; instant: boolean } | null>(null);
  const wdRef = useRef(wdDeg);
  useEffect(() => {
    wdRef.current = wdDeg;
  }, [wdDeg]);

  useEffect(() => {
    const [cx, cz] = center;
    const dist = radius * 2.1 + hubHeightM;
    const [dx, dz] = downwindDirectionVector(wdRef.current);
    let pos: THREE.Vector3;
    let tgt = new THREE.Vector3(cx, hubHeightM * 0.5, cz);
    switch (preset) {
      case "top":
        pos = new THREE.Vector3(cx, dist * 1.25, cz + 0.001);
        tgt = new THREE.Vector3(cx, 0, cz);
        break;
      case "side":
        // Crosswind, from the right-hand side of the flow.
        pos = new THREE.Vector3(cx - dz * dist * 0.95, hubHeightM * 1.4, cz + dx * dist * 0.95);
        tgt = new THREE.Vector3(cx, hubHeightM * 0.8, cz);
        break;
      case "downstream":
        pos = new THREE.Vector3(cx + dx * dist * 0.85, hubHeightM + rotorDiameterM * 0.9, cz + dz * dist * 0.85);
        tgt = new THREE.Vector3(cx, hubHeightM * 0.8, cz);
        break;
      default:
        pos = new THREE.Vector3(cx + dist * 0.62, dist * 0.5, cz + dist * 0.62);
    }
    const ctl = controls.current;
    anim.current = {
      fromPos: camera.position.clone(),
      toPos: pos,
      fromTgt: ctl ? ctl.target.clone() : tgt.clone(),
      toTgt: tgt,
      t: 0,
      // First mount / geometry change: jump straight there (applied in
      // useFrame, where the controls instance is guaranteed to exist).
      instant: nonce === 0,
    };
    // Only react to explicit preset requests (and first mount/geometry changes).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, nonce, center[0], center[1], radius, hubHeightM, rotorDiameterM, camera]);

  useFrame((_, delta) => {
    const a = anim.current;
    const ctl = controls.current;
    if (!a || a.t >= 1 || !ctl) return;
    a.t = a.instant ? 1 : Math.min(1, a.t + delta / 1.1);
    const e = a.t < 0.5 ? 4 * a.t ** 3 : 1 - (-2 * a.t + 2) ** 3 / 2;
    camera.position.lerpVectors(a.fromPos, a.toPos, e);
    ctl.target.lerpVectors(a.fromTgt, a.toTgt, e);
    ctl.update();
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      touches={TOUCHES}
      enableDamping
      dampingFactor={0.08}
      maxPolarAngle={Math.PI * 0.495}
      minDistance={rotorDiameterM * 0.8}
      maxDistance={radius * 8}
      onStart={() => {
        if (anim.current) anim.current.t = 1; // user takes over mid-animation
      }}
    />
  );
}
