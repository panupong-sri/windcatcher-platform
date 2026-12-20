import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildCost } from "./atlas/turbineCost";
import {
  byLimit, capexOf, closest, landInsight, limitInsight, mapInsight, patternInsight, spacingInsight, turnInsight,
  DEFAULT_GOAL, design, mostMw, rank, reasons, recommend, type Candidate, type Goal,
} from "./optimizer";
import type { LayoutOption, TurbineSearch, WindClass } from "./types";

const option = (spacingD: number, lossPct: number, landKm2: number, longM = 1000, shortM = 1000): LayoutOption => ({
  pattern: "square", spacingD, withinD: spacingD, betweenD: spacingD, turnDeg: 0, lossPct, landKm2, longM, shortM, layout: [{ x: 0, y: 0 }],
});
const OPTIONS = [option(3, 15, 1), option(5, 7.5, 2), option(8, 4, 5), option(3.5, 3, 0.8, 9000, 400)];

function turbine(id: string, oneGwh: number, options = OPTIONS, search: Partial<TurbineSearch> = {}, windClass: WindClass | null = "I"): Candidate {
  const spec = { ratedKw: 2500, rotorDiameterM: 110, hubHeightM: 100, cutInMs: 3, ratedMs: 12, cutOutMs: 25 };
  return { id, label: id, selection: { kind: "preset", name: id }, windClass, search: { spec, count: 12, mw: 30, oneGwh, meanWs: 7, setbackM: 170, options, mostInSite: null, ...search } };
}
const goal = (g: Partial<Goal> = {}): Goal => ({ ...DEFAULT_GOAL, ...g });

describe("choosing a layout", () => {
  it("takes the least land under the limit", () => {
    expect(design(turbine("A", 6), goal(), false).option!.spacingD).toBe(5);
    expect(design(turbine("A", 6), goal({ lossLimit: 5 }), false).option!.spacingD).toBe(8);
  });

  it("applies the shape rule on open land only", () => {
    expect(design(turbine("A", 6), goal(), true).option!.spacingD).toBe(3.5);
    expect(design(turbine("A", 6), goal({ maxRatio: 30 }), false).option!.spacingD).toBe(3.5);
  });

  it("shows the lowest loss when nothing meets the limit", () => {
    const d = design(turbine("A", 6), goal({ lossLimit: 2 }), false);
    expect([d.problem, d.option!.spacingD]).toEqual(["loss", 8]);
    expect(recommend([d])).toBeNull();
    expect(closest([d])).toBe(d);
  });
});

describe("choosing a turbine", () => {
  it("takes the cheapest, unless one within 2% needs less land", () => {
    const g = goal();
    const small = [option(4, 7.5, 1.5)];
    expect(recommend(rank([turbine("A", 6), turbine("B", 5.5, small)], g, false))!.id).toBe("A");
    const designs = rank([turbine("A", 6), turbine("B", 5.95, small)], g, false);
    const best = recommend(designs)!;
    expect(best.id).toBe("B");
    expect(reasons(best, designs, g)[0]).toContain("25% less land");
  });

  it("leaves out turbines that can't do the job", () => {
    const problem = (c: Candidate, drawn = false) => design(c, goal(), drawn).problem;
    expect(problem(turbine("weak", 9, OPTIONS, { meanWs: 7.6 }, "III"))).toBe("wind");
    expect(problem(turbine("mine", 9, OPTIONS, { meanWs: 12 }, null))).toBeNull();
    expect(problem(turbine("big", 9, OPTIONS, { mw: 40 }))).toBe("count");
    expect(problem(turbine("many", 9, [], { count: 80 }))).toBe("tooMany");
    const full = design(turbine("full", 9, [], { mostInSite: 5 }), goal(), true);
    expect(full.problem).toBe("noRoom");
    expect(full.note).toContain("12.5 MW");
    expect(mostMw([full])).toBe(12.5);
  });

  it("counts cost and energy after wakes", () => {
    const d = design(turbine("A", 6), goal(), false);
    expect(d.netGwh).toBeCloseTo(12 * 6 * 0.925);
    expect(d.cf).toBeCloseTo((100 * d.netGwh * 1000) / (30 * 8760));
    expect(design(turbine("A", 6), goal({ capex: 2082 }), false).cost).toBeGreaterThan(1.5 * d.cost);
    const spec = d.candidate.search.spec;
    expect(capexOf(spec, DEFAULT_GOAL.capex)).toBe(buildCost({ id: "", name: "", diameter: 110, hubHeight: 100, powerKw: [2500] }, 100));
  });
});

describe("chart insights", () => {
  const spread = [option(3, 12, 1), option(4, 8, 1.5), option(9, 2, 6), option(10, 1.5, 8)];
  const viewed = design(turbine("A", 10, spread), goal(), false);

  it("say what more land buys", () => {
    // 12 turbines x 10 GWh, from 8% to 1.5% loss.
    expect(landInsight(viewed, spread)).toContain("add 7.8 GWh");
    expect(landInsight(viewed, spread)).toContain("5.3 times the land");
    expect(landInsight(design(turbine("A", 10, spread), goal(), false, spread[3]), spread)).toContain("No wider");
    expect(spacingInsight(viewed.option!, spread)).toContain("3D to 4D saves 4.0 points of loss, but 9D to 10D only 0.5");
    expect(spacingInsight(spread[0], spread.slice(0, 2))).toContain("too few");
  });

  it("compare layout types at one spacing", () => {
    const row = { ...option(4, 3, 1), pattern: "row" as const };
    expect(patternInsight(spread[1], [...spread, row])).toBe("At 4D the single row loses least (3.0%) and the square grid most (8.0%).");
    expect(patternInsight(spread[1], [...spread, { ...row, lossPct: 7.8 }])).toContain("hardly matters");
    expect(patternInsight(spread[1], spread)).toBeNull();
  });

  it("weigh the two spacings by the land they cost", () => {
    const cell = (lossPct: number, landKm2: number) => ({ lossPct, landKm2 });
    const study = { steps: [3, 4], turns: [], cells: [[cell(10, 1), cell(8, 1.2)], [cell(8, 1.8), null]] };
    expect(mapInsight(study, option(3, 10, 1))).toContain("widening within a row helps more");
    expect(mapInsight({ ...study, cells: [[cell(10, 1), null], [cell(8, 1.8), null]] }, option(3, 10, 1))).toContain("only between rows");
    expect(mapInsight({ ...study, cells: [[cell(10, 1), null], [null, null]] }, option(3, 10, 1))).toContain("no room");
  });

  it("find the best and worst angle, and gaps", () => {
    const turn = (turnDeg: number, lossPct: number | null) => ({ turnDeg, lossPct });
    expect(turnInsight([turn(0, 9), turn(10, 4), turn(20, null)])).toMatch(/4\.0% turned 10° and 9\.0% turned 0°.*Gaps/);
    expect(turnInsight([turn(0, 4.1), turn(10, 4)])).toContain("hardly matters");
  });

  it("repeat the choice at other limits", () => {
    const rows = byLimit([turbine("A", 10, spread)], goal(), false);
    expect(rows.map((r) => r.best?.option!.spacingD)).toEqual([9, 9, 4, 4, 3]);
    expect(limitInsight(rows, 8)).toContain("same turbine wins");
    const two = byLimit([turbine("A", 10, [option(4, 5, 1)]), turbine("B", 12, [option(4, 9, 1)])], goal(), false);
    expect(limitInsight(two, 8)).toBe("A is the best turbine at 6% and 8%. Another turbine wins at 10% and 12%.");
    expect(limitInsight(byLimit([turbine("A", 10, [option(3, 11, 1)])], goal(), false), 8)).toContain("Too few");
  });
});

describe("saved state", () => {
  const saved = new Map<string, string>();
  beforeEach(() => {
    saved.clear();
    vi.resetModules();
    const localStorage = { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v), removeItem: (k: string) => saved.delete(k) };
    vi.stubGlobal("localStorage", localStorage);
    vi.stubGlobal("window", { localStorage });
  });

  it("opens sessions from before the optimizer and keeps its results out", async () => {
    saved.set("windcatcher", JSON.stringify({ version: 1, state: { location: { lat: 1, lon: 2 }, farm: { layout: [{ x: 0, y: 0 }], wakeModel: "GCL" } } }));
    const { useWindCatcherStore: store } = await import("./store");
    expect(store.getState().location).toEqual({ lat: 1, lon: 2 });
    expect(store.getState().goal).toEqual(DEFAULT_GOAL);
    expect(store.getState().siteMode).toBe("point");
    store.getState().setCandidates([turbine("A", 6)]);
    expect(store.getState().foundWith!.wakeModel).toBe("GCL");
    expect(JSON.parse(saved.get("windcatcher")!).state.candidates).toBeNull();
  });

  it("drops a search only when its inputs change", async () => {
    const { useWindCatcherStore: store } = await import("./store");
    const s = store.getState();
    const has = () => store.getState().candidates !== null;
    s.setCandidates([turbine("A", 6)]);
    s.setGoal({ lossLimit: 5, capex: 900 });
    s.setFarm({ wakeModel: "GCL" });
    expect(has()).toBe(true);
    s.setGoal({ targetMw: 50 });
    expect(has()).toBe(false);
    s.setCorners([{ lat: 1, lng: 1 }, { lat: 1, lng: 2 }, { lat: 2, lng: 2 }]);
    s.setSiteMode("polygon");
    expect(store.getState().location!.lat).toBeCloseTo(4 / 3, 4);
    s.setLocation({ lat: 5, lon: 5 });
    expect(store.getState().siteMode).toBe("point");
  });
});
