import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { DEFAULT_COSTS } from "./lcoe";
import { latitude, LAYERS, longitude, type Layer, type View } from "./maps";
import { hillshade, slice, speedAt, unpackZoom, windyLand, withMonths, zoomLat, zoomLon, zoomRow, zoomSteps, type Farms, type Region, type ThailandFile, type ZoomInfo } from "./thailand";
import { costCaution, misses, nationOutput, realityInsight, regionInsight, sliceInsight, thailandInsight } from "./thailandInsights";

const ROOT = join(__dirname, "../../public/atlas");
const read = <T,>(name: string) => JSON.parse(readFileSync(join(ROOT, name), "utf8")) as T;
const data = withMonths(read<ThailandFile>("thailand.json"));
const farms = read<Farms>("farms.json");
const zooms = data.zoom.regions.map((r) => unpackZoom(gunzipSync(readFileSync(join(ROOT, `zoom/${r.id}.bin`))), r, data.zoom));
const clean = (text: string) => {
  expect(text.length).toBeGreaterThan(30);
  expect(text).not.toMatch(/NaN|undefined|Infinity/);
};

describe("a small region by hand", () => {
  const region: Region = { id: "x", name: "X", south: 10, west: 100, slice: 10.5 };
  const info: ZoomInfo = { span: 1, size: 2, speedStep: 0.05, cfStep: 0.3, regions: [] };
  // Each row is a first value and the step to the next: speed, V80, low-wind, height × 2, province, rugged.
  const bytes = Uint8Array.from([120, 20, 100, 0, 10, 10, 0, 0, 20, 0, 0, 0, 1, 255, 0, 0, 44, 212, 10, 0, 1, 0, 1, 255, 1, 255, 0, 0]);
  const z = unpackZoom(bytes, region, info);

  it("unpacks every layer", () => {
    expect([...z.speed]).toEqual([120, 140, 100, 100]);
    expect([...z.cf.V80]).toEqual([10, 20, 0, 0]);
    expect([...z.height]).toEqual([300, 0, 10, 10]);
    expect([...z.province]).toEqual([1, 1, 1, 0]);
    expect(() => unpackZoom(bytes.slice(1), region, info)).toThrow();
  });

  it("measures windy land and leaves out other countries", () => {
    const quarter = 110.57 * 111.32 * 0.25;
    const north = quarter * Math.cos((10.75 * Math.PI) / 180);
    const at = windyLand(z, 6);
    expect(at.km2).toBeCloseTo(2 * north, 3);
    expect(at.steep).toBeCloseTo(north, 3);
    expect(at.land).toBeGreaterThan(at.km2);
    expect(windyLand(z, 7).km2).toBeCloseTo(north, 3);
  });

  it("cuts a slice, with gaps outside Thailand", () => {
    expect(slice(z, 1)).toEqual([{ height: 10, speed: expect.closeTo(5.025, 6) }, { height: 10, speed: null }]);
    expect(zoomRow(z, zoomLat(z, 1))).toBe(1);
  });

  it("gives values for the stored steps", () => {
    expect(zoomSteps(z, "ws", DEFAULT_COSTS, 1)[120]).toBeCloseTo(6.025, 5);
    expect(zoomSteps(z, "cf", DEFAULT_COSTS, 1)[100]).toBeCloseTo(30 * 0.85, 4);
    expect([...hillshade(z)].every((v) => v >= 0.5 && v <= 1.35)).toBe(true);
  });
});

describe("the built maps", () => {
  it("show the same wind when zoomed in", () => {
    for (const z of zooms) {
      const points = 20;
      let checked = 0;
      data.cells.row.forEach((_, i) => {
        if (i % 37) return;
        const [lat, lon] = [latitude(data, i), longitude(data, i)];
        const row = Math.round(((z.region.south + z.span - lat) / z.span) * z.size) - points / 2;
        const col = Math.round(((lon - z.region.west) / z.span) * z.size) - points / 2;
        if (row < 0 || col < 0 || row + points > z.size || col + points > z.size) return;
        let [sum, n] = [0, 0];
        for (let r = row; r < row + points; r++)
          for (let c = col; c < col + points; c++) if (z.province[r * z.size + c]) [sum, n] = [sum + speedAt(z.speed[r * z.size + c], z.speedStep), n + 1];
        expect(Math.abs(sum / n - data.cells.ws[i])).toBeLessThan(0.08);
        checked++;
      });
      expect(checked).toBeGreaterThan(5);
    }
  });

  it("put the wind farms on land inside Thailand", () => {
    const z = zooms[0];
    const lam = farms.farms.find((f) => f.name === "Lam Takhong")!;
    const col = Math.floor(((lam.lon - z.region.west) / z.span) * z.size);
    const at = zoomRow(z, lam.lat) * z.size + col;
    expect(Math.abs(zoomLon(z, col) - lam.lon)).toBeLessThan(0.003);
    expect(data.provinces[z.province[at] - 1].name).toBe("Nakhon Ratchasima");
    expect(z.height[at]).toBeGreaterThan(400);
  });

  it("give a full sentence for every view", () => {
    for (const layer of Object.keys(LAYERS) as Layer[])
      for (const land of ["typical", "top"] as const) {
        const view: View = { land, turbine: "LOWWIND", costs: DEFAULT_COSTS };
        clean(thailandInsight(data, layer, view, 0));
      }
    for (const z of zooms) {
      for (const limit of [4, 6, 7.5, 9]) clean(regionInsight(z.region.name, windyLand(z, limit), limit, data.country));
      for (const row of [0, 200, 599]) clean(sliceInsight(slice(z, row)));
    }
  });
});

describe("real wind farms", () => {
  it("says so where the model is more than 5 points off", () => {
    expect(misses(farms, DEFAULT_COSTS).map((f) => f.name)).toEqual(["Chaiyaphum"]);
    expect(costCaution(farms, DEFAULT_COSTS)).toMatch(/optimistic.*Chaiyaphum/);
    clean(realityInsight(farms, DEFAULT_COSTS));
    // 35% losses would hide the gap there, so the caution follows the slider.
    expect(misses(farms, { ...DEFAULT_COSTS, losses: 35 }).map((f) => f.name)).not.toContain("Chaiyaphum");
  });

  it("works out Thailand's yearly average", () => {
    expect(nationOutput(farms.nation)).toBeCloseTo(26, 0);
  });
});
