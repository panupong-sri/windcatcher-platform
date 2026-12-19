import type { FlowVolumeResponse } from "./types";

/** Decoded 3D wake field. `data[(iz * ny + iy) * nx + ix]` is WS_eff/ws as a
 * byte (255 = free stream) — already in WebGL Data3DTexture memory order, so
 * the same array feeds the GPU raymarcher and CPU-side sampling. */
export type FlowVolume = Omit<FlowVolumeResponse, "ratio"> & { data: Uint8Array };

export function decodeFlowVolume(res: FlowVolumeResponse): FlowVolume {
  const { ratio, ...rest } = res;
  const bin = atob(ratio);
  const data = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
  return { ...rest, data };
}

/** Trilinear WS_eff/ws (0..1) at layout-space (x, y, h). Outside the box
 * the nearest edge value is used (free stream at the upwind margin). */
export function sampleRatio(vol: FlowVolume, x: number, y: number, h: number): number {
  const { nx, ny, nz, xMin, xMax, yMin, yMax, zMax, data } = vol;
  const fx = clamp(((x - xMin) / (xMax - xMin)) * (nx - 1), 0, nx - 1);
  const fy = clamp(((y - yMin) / (yMax - yMin)) * (ny - 1), 0, ny - 1);
  const fz = clamp((h / zMax) * (nz - 1), 0, nz - 1);
  const x0 = Math.min(nx - 2, Math.floor(fx));
  const y0 = Math.min(ny - 2, Math.floor(fy));
  const z0 = Math.min(nz - 2, Math.floor(fz));
  const tx = fx - x0;
  const ty = fy - y0;
  const tz = fz - z0;
  const at = (ix: number, iy: number, iz: number) => data[(iz * ny + iy) * nx + ix];
  const c00 = at(x0, y0, z0) * (1 - tx) + at(x0 + 1, y0, z0) * tx;
  const c10 = at(x0, y0 + 1, z0) * (1 - tx) + at(x0 + 1, y0 + 1, z0) * tx;
  const c01 = at(x0, y0, z0 + 1) * (1 - tx) + at(x0 + 1, y0, z0 + 1) * tx;
  const c11 = at(x0, y0 + 1, z0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1, z0 + 1) * tx;
  const c0 = c00 * (1 - ty) + c10 * ty;
  const c1 = c01 * (1 - ty) + c11 * ty;
  return (c0 * (1 - tz) + c1 * tz) / 255;
}

function clamp(v: number, lo: number, hi: number) {
  return v < lo ? lo : v > hi ? hi : v;
}
