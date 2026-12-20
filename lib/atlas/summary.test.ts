import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { labEnding, layoutEnding, sizesEnding, thailandEnding } from "./endings";
import { decode, extremes, freeEnergy, turnCurve, type Rose } from "./layout";
import { costFactor, DEFAULT_COSTS } from "./lcoe";
import { delivered, lcoeAt } from "./maps";
import { compare, costsOf } from "./sizes";
import { choicesInsight, costChoices } from "./summary";
import { withMonths } from "./thailand";

const read = (n: string) => JSON.parse(readFileSync(`public/atlas/${n}`, "utf8"));
const data = withMonths(read("thailand.json"));
const file = read("turbines.json");
const farm = decode(read("layouts.json"));
const rose = (read("roses.json") as Rose[]).find((r) => r.id === "huaibong")!;
const extra = read("finance.json").extra.THA;
const curve = turnCurve(farm, freeEnergy(farm, rose), { layout: "square", spacing: 5, model: "NOJ" });
const { best, worst } = extremes(curve);
const run = (costs = DEFAULT_COSTS) => costChoices({ country: data.country, extra, costs, file, wind: rose.at100!, angle: { best: curve[best], worst: curve[worst] } });
const texts = (costs = DEFAULT_COSTS) => choicesInsight(run(costs).choices);

it("starts from the cost on the Thailand map", () => {
  const { base, choices } = run();
  const cost = (land: "typical" | "top", points = 0) => lcoeAt(costFactor(DEFAULT_COSTS, points), delivered(data.country.cf.V80[land], DEFAULT_COSTS));
  expect(base).toBeCloseTo(cost("top"), 9);
  const of = (id: string) => choices.find((c) => c.id === id)!;
  expect(of("place")).toMatchObject({ cheap: base });
  expect(of("place").dear).toBeCloseTo(cost("typical"), 9);
  expect(of("money").dear).toBeCloseTo(cost("top", extra), 9);
});

it("keeps the starting farm inside every bar, and sorts by effect", () => {
  const { base, choices } = run();
  for (const c of choices) {
    expect(c.dear).toBeGreaterThanOrEqual(base - 1e-9);
    expect(c.cheap).toBeLessThanOrEqual(base + 1e-9);
  }
  const effect = choices.map((c) => c.dear / c.cheap);
  expect(effect).toEqual([...effect].sort((a, b) => b - a));
  expect(choices[0].id).toBe("place");
});

it("writes whole sentences", () => {
  const rows = compare(read("sizes.json"), file, rose, { mw: 10, density: 5, tower: "own", model: "NOJ" });
  const all = [
    texts(), texts({ ...DEFAULT_COSTS, capex: 3001, rate: 12 }), thailandEnding(data, read("farms.json")), labEnding(21.4, 3.7),
    layoutEnding(curve, 16), sizesEnding(rows, 10, costsOf(rows, "size")),
  ];
  for (const t of all) {
    expect(t).toMatch(/[.?]$/);
    expect(t).not.toMatch(/NaN|undefined|Infinity/);
  }
  console.log(all.join("\n"));
});
