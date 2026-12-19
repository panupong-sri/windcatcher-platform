import { describe, it, expect } from "vitest";
import { decodeFlowVolume, sampleRatio } from "./flowVolume";
import type { FlowVolumeResponse } from "./types";

// 3x2x2 box, x in [0,200], y in [0,100], h in [0,50]; value encodes its own
// (ix, iy, iz) so a wrong memory order shows up as a wrong number.
function makeVolume(): FlowVolumeResponse {
  const nx = 3, ny = 2, nz = 2;
  const bytes = new Uint8Array(nx * ny * nz);
  for (let iz = 0; iz < nz; iz++)
    for (let iy = 0; iy < ny; iy++)
      for (let ix = 0; ix < nx; ix++) bytes[(iz * ny + iy) * nx + ix] = ix * 10 + iy * 50 + iz * 100;
  return {
    nx, ny, nz, xMin: 0, xMax: 200, yMin: 0, yMax: 100, zMax: 50,
    ratio: Buffer.from(bytes).toString("base64"),
    minRatio: 0, turbines: [], freePowerKw: 0, farmPowerKw: 0, wakeLossPct: 0, ws: 9, wd: 270,
  };
}

describe("flow volume decode + sampling", () => {
  const vol = decodeFlowVolume(makeVolume());

  it("decodes base64 into x-fastest (iz, iy, ix) order, matching the backend's meshgrid(gz, gy, gx, 'ij') ravel", () => {
    expect(vol.data.length).toBe(12);
    expect(vol.data[(1 * 2 + 1) * 3 + 2]).toBe(2 * 10 + 1 * 50 + 1 * 100);
  });

  it("hits grid nodes exactly at the box corners", () => {
    expect(sampleRatio(vol, 0, 0, 0) * 255).toBeCloseTo(0, 6);
    expect(sampleRatio(vol, 200, 0, 0) * 255).toBeCloseTo(20, 6);
    expect(sampleRatio(vol, 0, 100, 0) * 255).toBeCloseTo(50, 6);
    expect(sampleRatio(vol, 0, 0, 50) * 255).toBeCloseTo(100, 6);
  });

  it("interpolates linearly between nodes and clamps outside the box", () => {
    expect(sampleRatio(vol, 50, 50, 25) * 255).toBeCloseTo(5 + 25 + 50, 6);
    expect(sampleRatio(vol, -500, 0, -10) * 255).toBeCloseTo(0, 6);
  });
});
