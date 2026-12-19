"use client";

import { useMemo } from "react";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { sourceDirectionVector } from "@/lib/windAngle";

const RING_COLOR = "#5c6f80";
const ARROW_COLOR = "#0e6e66";

/** Ground-level compass ring around the farm with cardinal labels and an
 * inflow arrow on the upwind side pointing into the farm — replaces the
 * old floating wind arrow, which was hard to read from low camera angles. */
export function Compass({
  center,
  radius,
  wdDeg,
  wsMs,
}: {
  center: [number, number];
  radius: number;
  wdDeg: number;
  wsMs: number;
}) {
  const ticks = useMemo(() => {
    const segs: number[] = [];
    for (let deg = 0; deg < 360; deg += 10) {
      const [sx, sz] = sourceDirectionVector(deg);
      const len = deg % 90 === 0 ? radius * 0.05 : deg % 30 === 0 ? radius * 0.03 : radius * 0.015;
      segs.push(sx * radius, 0, sz * radius, sx * (radius - len), 0, sz * (radius - len));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(segs, 3));
    return geo;
  }, [radius]);

  const arrowShape = useMemo(() => {
    const w = radius * 0.035;
    const len = radius * 0.16;
    const s = new THREE.Shape();
    // Points along +Y in shape space; mapped to "inward" by the group rotation.
    s.moveTo(-w * 0.45, 0);
    s.lineTo(w * 0.45, 0);
    s.lineTo(w * 0.45, len * 0.62);
    s.lineTo(w * 1.3, len * 0.62);
    s.lineTo(0, len);
    s.lineTo(-w * 1.3, len * 0.62);
    s.lineTo(-w * 0.45, len * 0.62);
    s.closePath();
    return s;
  }, [radius]);

  const [sx, sz] = sourceDirectionVector(wdDeg);
  const arrowStart = radius * 1.2;
  // Rotation about Y so the shape's +Y (after laying flat) points from the source bearing toward the centre.
  const inwardYaw = Math.atan2(-sx, -sz);

  const cardinals: [string, number][] = [["N", 0], ["E", 90], ["S", 180], ["W", 270]];

  return (
    <group position={[center[0], 0.4, center[1]]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[radius * 0.997, radius * 1.003, 128]} />
        <meshBasicMaterial color={RING_COLOR} transparent opacity={0.55} depthWrite={false} />
      </mesh>
      <lineSegments geometry={ticks}>
        <lineBasicMaterial color={RING_COLOR} transparent opacity={0.7} />
      </lineSegments>

      {cardinals.map(([label, deg]) => {
        const [cx, cz] = sourceDirectionVector(deg);
        return (
          <Html key={label} position={[cx * radius * 1.07, 0, cz * radius * 1.07]} center zIndexRange={[5, 0]}>
            <span className="pointer-events-none font-mono text-[11px] font-semibold text-ink-600 select-none">{label}</span>
          </Html>
        );
      })}

      <group position={[sx * arrowStart, 0.2, sz * arrowStart]} rotation={[0, inwardYaw, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, Math.PI]}>
          <shapeGeometry args={[arrowShape]} />
          <meshBasicMaterial color={ARROW_COLOR} transparent opacity={0.9} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      </group>
      <Html position={[sx * radius * 1.42, 0, sz * radius * 1.42]} center zIndexRange={[5, 0]}>
        <div className="pointer-events-none rounded-sm border border-wind-500/40 bg-white/85 px-1.5 py-0.5 font-mono text-[10px] whitespace-nowrap text-wind-700 shadow-sm select-none">
          Inflow {wsMs.toFixed(1)} m/s · {wdDeg}°
        </div>
      </Html>
    </group>
  );
}
