import { describe, expect, it } from "vitest";
import { outlineProblem, parseOutline } from "./coordinates";
import { areaM2, centre, crossesItself, toLatLng, toMetres } from "./sitePolygon";

const SQUARE = [{ lat: 15.2, lng: 101.5 }, { lat: 15.2, lng: 101.51 }, { lat: 15.21, lng: 101.51 }, { lat: 15.21, lng: 101.5 }];
const BOW = [SQUARE[0], SQUARE[2], SQUARE[1], SQUARE[3]];

describe("site outline", () => {
  it("measures metres and area", () => {
    const pin = centre(SQUARE);
    expect(pin).toEqual({ lat: 15.205, lon: 101.505 });
    const m = toMetres(SQUARE, pin);
    expect(m[2].x - m[0].x).toBeCloseTo(1074, -1);
    expect(m[2].y - m[0].y).toBeCloseTo(1113, -1);
    expect(areaM2(SQUARE) / 1e6).toBeCloseTo(1.196, 2);
    const back = toLatLng(m, pin);
    back.forEach((p, i) => {
      expect(p.lat).toBeCloseTo(SQUARE[i].lat, 4);
      expect(p.lng).toBeCloseTo(SQUARE[i].lng, 4);
    });
  });

  it("notices crossing edges", () => {
    expect(crossesItself(SQUARE)).toBe(false);
    expect(crossesItself(BOW)).toBe(true);
    expect(outlineProblem(BOW)).toContain("crosses itself");
  });

  it("reads typed corners", () => {
    expect(parseOutline("15.2, 101.5\n15.2, 101.51\n\n15.21, 101.51\n15.2, 101.5").value).toHaveLength(3);
    expect(parseOutline("").error).toContain("three corners");
    expect(parseOutline("15.2, 101.5\nhello").error).toContain("Line 2");
    expect(parseOutline("15.2, 101.5\n15.3, 101.5\n15.4, 101.5").error).toContain("enclose");
    expect(parseOutline("15, 101\n15, 102\n16, 102").error).toContain("500 km²");
  });
});
