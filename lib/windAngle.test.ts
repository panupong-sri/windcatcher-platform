import { describe, it, expect } from "vitest";
import { sourceDirectionVector, downwindDirectionVector, yawFromWindDirection, layoutToWorld } from "./windAngle";

describe("sourceDirectionVector", () => {
  it("points toward the compass bearing wd is measured from (0=N=-Z, 90=E=+X, 180=S=+Z, 270=W=-X)", () => {
    const cases: [number, [number, number]][] = [
      [0, [0, -1]],
      [90, [1, 0]],
      [180, [0, 1]],
      [270, [-1, 0]],
    ];
    for (const [wd, [ex, ez]] of cases) {
      const [x, z] = sourceDirectionVector(wd);
      expect(x).toBeCloseTo(ex, 10);
      expect(z).toBeCloseTo(ez, 10);
    }
  });
});

describe("downwindDirectionVector", () => {
  it("is the exact opposite of the source direction", () => {
    for (const wd of [0, 45, 90, 180, 233, 270, 359]) {
      const [sx, sz] = sourceDirectionVector(wd);
      const [dx, dz] = downwindDirectionVector(wd);
      expect(dx).toBeCloseTo(-sx, 10);
      expect(dz).toBeCloseTo(-sz, 10);
    }
  });
});

describe("yawFromWindDirection", () => {
  it("rotating local +Z by the returned yaw around Y reproduces sourceDirectionVector", () => {
    // three.js Y-axis rotation of (0,0,1) by angle theta -> (sin(theta), 0, cos(theta)).
    for (const wd of [0, 30, 90, 145, 200, 270, 310]) {
      const yaw = yawFromWindDirection(wd);
      const forward: [number, number] = [Math.sin(yaw), Math.cos(yaw)];
      const [sx, sz] = sourceDirectionVector(wd);
      expect(forward[0]).toBeCloseTo(sx, 10);
      expect(forward[1]).toBeCloseTo(sz, 10);
    }
  });
});

describe("layoutToWorld", () => {
  it("keeps x and negates y", () => {
    expect(layoutToWorld(120, 340)).toEqual([120, -340]);
    expect(layoutToWorld(-50, -20)).toEqual([-50, 20]);
  });
});

describe("downwindDirectionVector <-> backend layout-space convention", () => {
  it("matches (-sin(wd), -cos(wd)) in layout space (x=east, y=north), the exact formula in " +
    "compute_flow_map_vertical()'s `downwind` vector (backend/app/services/pywake_calc.py) — " +
    "a regression guard for that cross-language invariant", () => {
    for (const wd of [0, 45, 90, 135, 180, 225, 270, 315]) {
      const rad = (wd * Math.PI) / 180;
      const layoutVec: [number, number] = [-Math.sin(rad), -Math.cos(rad)];
      const expectedWorld = layoutToWorld(...layoutVec);
      const [wx, wz] = downwindDirectionVector(wd);
      expect(wx).toBeCloseTo(expectedWorld[0], 10);
      expect(wz).toBeCloseTo(expectedWorld[1], 10);
    }
  });
});
