import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { hexToRgb, WAKE_RAMP } from "@/lib/colorRamp";
import type { FlowVolume } from "@/lib/flowVolume";

/** Uploads the decoded wake volume as a single-channel 3D texture. The byte
 * array is already in Data3DTexture order (x fastest, then y, then height),
 * so no reshuffling happens here. Hardware trilinear filtering does the
 * smoothing between PyWake grid nodes. */
export function useVolumeTexture(volume: FlowVolume | null): THREE.Data3DTexture | null {
  const texture = useMemo(() => {
    if (!volume) return null;
    const tex = new THREE.Data3DTexture(volume.data, volume.nx, volume.ny, volume.nz);
    tex.format = THREE.RedFormat;
    tex.type = THREE.UnsignedByteType;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.wrapS = tex.wrapT = tex.wrapR = THREE.ClampToEdgeWrapping;
    tex.unpackAlignment = 1;
    tex.needsUpdate = true;
    return tex;
  }, [volume]);
  useEffect(() => () => texture?.dispose(), [texture]);
  return texture;
}

/** WAKE_RAMP baked into a 256x1 lookup texture (sRGB, decoded to linear by
 * the GPU on sampling) so every wake shader colors deficit identically. */
export function useRampTexture(): THREE.DataTexture {
  const texture = useMemo(() => {
    const n = 256;
    const stops = WAKE_RAMP.map(hexToRgb);
    const data = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      const s = (i / (n - 1)) * (stops.length - 1);
      const k = Math.min(stops.length - 2, Math.floor(s));
      const f = s - k;
      for (let c = 0; c < 3; c++) data[i * 4 + c] = Math.round(stops[k][c] + (stops[k + 1][c] - stops[k][c]) * f);
      data[i * 4 + 3] = 255;
    }
    const tex = new THREE.DataTexture(data, n, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

/** Deficit that maps to the darkest ramp color — the strongest deficit in
 * the current field, clamped so a near-singular Gaussian near-wake (ratio
 * ~0 right behind a rotor) doesn't wash every other wake out to pale. */
export function displayMaxDeficit(volume: FlowVolume): number {
  return Math.min(0.7, Math.max(0.2, 1 - volume.minRatio));
}

/** GLSL: world -> layout-space volume lookup. World axes are +X=east,
 * +Y=up, -Z=north (see windAngle.ts), so layout y = -world.z. Grid nodes
 * sit at texel centres, hence the (0.5 + t*(n-1))/n remap. */
export const VOLUME_SAMPLE_GLSL = /* glsl */ `
  precision highp sampler3D;
  uniform sampler3D uVolume;
  uniform vec3 uLayoutMin;   // (xMin, yMin, 0)
  uniform vec3 uLayoutSize;  // (xMax-xMin, yMax-yMin, zMax)
  uniform vec3 uDims;        // (nx, ny, nz)

  vec3 volumeCoord(vec3 world) {
    return vec3(world.x - uLayoutMin.x, -world.z - uLayoutMin.y, world.y) / uLayoutSize;
  }
  float sampleRatio(vec3 t) {
    return texture(uVolume, (0.5 + t * (uDims - 1.0)) / uDims).r;
  }
`;

export function volumeUniformValues(volume: FlowVolume) {
  return {
    uLayoutMin: new THREE.Vector3(volume.xMin, volume.yMin, 0),
    uLayoutSize: new THREE.Vector3(volume.xMax - volume.xMin, volume.yMax - volume.yMin, volume.zMax),
    uDims: new THREE.Vector3(volume.nx, volume.ny, volume.nz),
  };
}
