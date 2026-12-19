import { execSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parsePoint } from "./coordinates";

describe("parsePoint", () => {
  it("reads common forms", () => {
    for (const t of ["13.7563, 100.5018", " 13.7563 100.5018 ", "(13.7563, 100.5018)", "13.7563°; 100.5018°"]) {
      expect(parsePoint(t).value, t).toEqual({ lat: 13.7563, lng: 100.5018 });
    }
    expect(parsePoint("−33.9, 18.6").value).toEqual({ lat: -33.9, lng: 18.6 });
  });

  it("explains mistakes", () => {
    expect(parsePoint("100.5018, 13.7563").error).toContain("swapped");
    expect(parsePoint("95, 120").error).toContain("Latitude must");
    expect(parsePoint("13, 190").error).toContain("Longitude must");
    for (const t of ["", "13.7563", "Bangkok", "13,75, 100,5", "13.1, 100.2, 5"]) expect(parsePoint(t).error, t).toContain("decimal");
  });
});

it("keeps map sources we have no licence for out of the app", () => {
  const found = execSync(`grep -rlE "arcgisonline|react-leaflet|google\\.com/vt" app components lib package.json --exclude=coordinates.test.ts || true`, {
    cwd: join(__dirname, ".."),
    encoding: "utf8",
  });
  expect(found).toBe("");
});
