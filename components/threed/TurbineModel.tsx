"use client";

import { useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { yawFromWindDirection } from "@/lib/windAngle";
import type { TurbineAssets } from "./turbineAssets";

const BLADE_ANGLES = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];

export function TurbineModel({
  assets,
  position,
  hubHeightM,
  wdDeg,
  wsMs,
  cutInMs = 3,
  spinning = true,
  phase = 0,
  onSelect,
  onHover,
}: {
  assets: TurbineAssets;
  position: [number, number, number];
  hubHeightM: number;
  wdDeg: number;
  /** Effective (waked) wind speed at this rotor — drives the spin rate. */
  wsMs: number;
  cutInMs?: number;
  spinning?: boolean;
  /** Initial rotor angle, so a farm doesn't spin in lock-step. */
  phase?: number;
  onSelect?: () => void;
  onHover?: (hovered: boolean) => void;
}) {
  const rotorRef = useRef<THREE.Group>(null);
  const yawRef = useRef<THREE.Group>(null);
  const yaw = yawFromWindDirection(wdDeg);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    if (yawRef.current) {
      // Ease toward the target yaw rather than snapping, so direction changes read as motion.
      const current = yawRef.current.rotation.y;
      const diff = Math.atan2(Math.sin(yaw - current), Math.cos(yaw - current));
      yawRef.current.rotation.y = current + diff * Math.min(1, dt * 2);
    }
    if (spinning && rotorRef.current) {
      const above = Math.max(0, wsMs - cutInMs);
      const rpm = Math.min(18, above * 1.4); // visual only, clamped
      rotorRef.current.rotation.z += dt * (rpm / 60) * Math.PI * 2;
    }
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelect?.();
  };
  const handleOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    onHover?.(true);
  };
  const handleOut = () => onHover?.(false);

  const a = assets;
  return (
    <group position={position} onClick={handleClick} onPointerOver={handleOver} onPointerOut={handleOut}>
      <mesh geometry={a.foundation} material={a.concrete} position={[0, 0.6, 0]} receiveShadow />
      <mesh geometry={a.tower} material={a.white} position={[0, hubHeightM / 2, 0]} castShadow receiveShadow />

      {/* Yaw group: nacelle + rotor rotate about the tower axis to face the wind (rotor on local +Z). */}
      <group ref={yawRef} position={[0, hubHeightM, 0]} rotation={[0, yaw, 0]}>
        <mesh geometry={a.nacelle} material={a.white} position={[0, a.nacelleR * 0.25, a.nacelleZ]} castShadow />
        <group ref={rotorRef} position={[0, 0, a.rotorZ]} rotation={[0, 0, phase]}>
          <mesh geometry={a.spinner} material={a.white} castShadow />
          {BLADE_ANGLES.map((ang) => (
            <mesh key={ang} geometry={a.blade} material={a.white} rotation={[0, 0, ang]} castShadow />
          ))}
        </group>
        <mesh geometry={a.hitRotor} material={a.hitMaterial} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, a.rotorZ]} />
      </group>
    </group>
  );
}
