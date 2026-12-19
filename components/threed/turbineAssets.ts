import { useEffect, useMemo } from "react";
import * as THREE from "three";

/** Proportions derived from rotor diameter / hub height so any preset or
 * custom turbine looks plausible (tuned against the V80 and DTU 10 MW). */
export function turbineDimensions(hubHeightM: number, rotorDiameterM: number) {
  const d = rotorDiameterM;
  const towerBaseR = Math.max(d * 0.026, hubHeightM * 0.022, 0.8);
  const nacelleR = d * 0.028;
  const nacelleLen = d * 0.13;
  return {
    towerBaseR,
    towerTopR: towerBaseR * 0.6,
    nacelleR,
    nacelleLen,
    // Nacelle centre sits slightly forward of the tower axis; rotor plane ahead of it.
    nacelleZ: nacelleLen * 0.12,
    rotorZ: nacelleLen * 0.62 + nacelleR * 0.4,
    spinnerR: nacelleR * 1.05,
    bladeRoot: nacelleR * 0.7,
    bladeLen: d / 2 - nacelleR * 0.7,
  };
}

/** Blade along local +Y, chord along X (rotor plane), thickness along Z
 * (shaft axis). Airfoil-ish cross-section swept root -> tip with a
 * realistic chord taper (max chord ~20% span), thickness ratio falling from
 * a round root to ~18%, and ~14 deg of twist. */
function buildBladeGeometry(length: number, rootOffset: number): THREE.BufferGeometry {
  const spanSteps = 18;
  const ring = 14;
  const maxChord = length * 0.085;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= spanSteps; i++) {
    const s = i / spanSteps;
    const chord =
      s < 0.2
        ? maxChord * (0.62 + 0.38 * Math.sin((s / 0.2) * Math.PI * 0.5))
        : maxChord * (1 - 0.72 * Math.pow((s - 0.2) / 0.8, 0.85));
    const tRatio = s < 0.3 ? 1 - (1 - 0.18) * Math.pow(s / 0.3, 0.7) : 0.18;
    const thickness = Math.max(chord * tRatio, length * 0.002);
    const twist = THREE.MathUtils.degToRad(14 * Math.pow(1 - s, 1.6));
    const cosT = Math.cos(twist);
    const sinT = Math.sin(twist);
    const y = rootOffset + s * length;
    for (let j = 0; j < ring; j++) {
      const a = (j / ring) * Math.PI * 2;
      // Leading edge at +X (rounded), trailing edge at -X (sharper).
      const cx = Math.cos(a);
      const px = cx >= 0 ? cx * chord * 0.3 : cx * chord * 0.7;
      const pz = Math.sin(a) * thickness * 0.5 * (cx >= 0 ? 1 : 0.35 + 0.65 * (1 + cx));
      positions.push(px * cosT - pz * sinT, y, px * sinT + pz * cosT);
    }
  }
  for (let i = 0; i < spanSteps; i++) {
    for (let j = 0; j < ring; j++) {
      const a = i * ring + j;
      const b = i * ring + ((j + 1) % ring);
      const c = (i + 1) * ring + j;
      const e = (i + 1) * ring + ((j + 1) % ring);
      indices.push(a, b, c, b, e, c);
    }
  }
  // Tip cap.
  const tip = positions.length / 3;
  positions.push(0, rootOffset + length * 1.004, 0);
  for (let j = 0; j < ring; j++) indices.push(spanSteps * ring + j, spanSteps * ring + ((j + 1) % ring), tip);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export type TurbineAssets = ReturnType<typeof turbineDimensions> & {
  tower: THREE.BufferGeometry;
  foundation: THREE.BufferGeometry;
  nacelle: THREE.BufferGeometry;
  spinner: THREE.BufferGeometry;
  blade: THREE.BufferGeometry;
  hitRotor: THREE.BufferGeometry;
  white: THREE.MeshStandardMaterial;
  grey: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  hitMaterial: THREE.MeshBasicMaterial;
};

/** One set of geometries/materials shared by every turbine in the farm
 * (up to 60), instead of rebuilding them per instance. */
export function useTurbineAssets(hubHeightM: number, rotorDiameterM: number): TurbineAssets {
  const assets = useMemo<TurbineAssets>(() => {
    const dims = turbineDimensions(hubHeightM, rotorDiameterM);
    const nacelle = new THREE.CapsuleGeometry(dims.nacelleR, dims.nacelleLen - 2 * dims.nacelleR, 6, 18);
    nacelle.rotateX(Math.PI / 2);
    const spinner = new THREE.SphereGeometry(dims.spinnerR, 20, 14);
    spinner.scale(1, 1, 1.45);
    return {
      ...dims,
      tower: new THREE.CylinderGeometry(dims.towerTopR, dims.towerBaseR, hubHeightM, 28, 1, true),
      foundation: new THREE.CylinderGeometry(dims.towerBaseR * 2.2, dims.towerBaseR * 2.6, 1.2, 28),
      nacelle,
      spinner,
      blade: buildBladeGeometry(dims.bladeLen, dims.bladeRoot),
      // Invisible, generous click target — the real blades are thin and moving.
      hitRotor: new THREE.CylinderGeometry(rotorDiameterM / 2, rotorDiameterM / 2, dims.nacelleLen, 20, 1),
      white: new THREE.MeshStandardMaterial({ color: "#f2f4f6", roughness: 0.42, metalness: 0.04 }),
      grey: new THREE.MeshStandardMaterial({ color: "#d5dade", roughness: 0.5, metalness: 0.06 }),
      concrete: new THREE.MeshStandardMaterial({ color: "#9aa5ab", roughness: 0.95 }),
      hitMaterial: new THREE.MeshBasicMaterial({ visible: false }),
    };
  }, [hubHeightM, rotorDiameterM]);

  useEffect(
    () => () => {
      for (const v of Object.values(assets)) {
        if (v instanceof THREE.BufferGeometry || v instanceof THREE.Material) v.dispose();
      }
    },
    [assets]
  );
  return assets;
}
