import { create } from "zustand";
import type { Layout, Model } from "./layout";
import { DEFAULT_COSTS, type Costs } from "./lcoe";
import type { Land, Layer, MapTurbine } from "./maps";
import type { CostBasis, SizeId, Tower } from "./sizes";
import { lowestHub, type Turbine, type Wind } from "./wind";

type AtlasState = {
  rose: string;
  layout: Layout;
  spacing: number;
  /** Degrees clockwise from rows running east to west, 0 to 179. */
  turn: number;
  model: Model;
  /** Wind direction of the wake drawing, or null for the most common one. */
  from: number | null;
  set: (patch: Partial<Pick<AtlasState, "layout" | "spacing" | "model" | "from">>) => void;
  setRose: (rose: string) => void;
  setTurn: (turn: number) => void;
};

type LabState = {
  wind: Wind;
  turbine: string;
  hub: number;
  /** Place that gives the calendar. Stays when a slider moves. */
  site: string;
  /** Year on the clock, as an index, and its chosen day, 0 to 364. */
  calendar: number;
  day: number;
  setWind: (patch: Partial<Wind>) => void;
  setTurbine: (turbine: Turbine) => void;
  setHub: (hub: number) => void;
  setSite: (site: string, wind: Wind) => void;
  setCalendar: (calendar: number) => void;
  setDay: (day: number) => void;
};

/** Choices of the Wind lab. Starts with the wind at Huai Bong. */
export const useLabStore = create<LabState>()((set) => ({
  wind: { mean: 6.3, k: 2.4, shear: 0.22 },
  turbine: "V80",
  hub: 100,
  site: "huaibong",
  calendar: 2,
  day: 14,
  setWind: (patch) => set((s) => ({ wind: { ...s.wind, ...patch } })),
  // A bigger rotor may need a taller tower.
  setTurbine: (turbine) => set((s) => ({ turbine: turbine.id, hub: Math.max(s.hub, lowestHub(turbine)) })),
  setHub: (hub) => set({ hub }),
  setSite: (site, wind) => set({ site, wind }),
  setCalendar: (calendar) => set({ calendar }),
  setDay: (day) => set({ day }),
}));

/** Shared by every chart of the layout chapter. Kept in memory only. */
export const useAtlasStore = create<AtlasState>()((set) => ({
  rose: "huaibong",
  layout: "square",
  spacing: 5,
  turn: 0,
  model: "NOJ",
  from: null,
  set: (patch) => set(patch),
  setRose: (rose) => set({ rose, from: null }),
  setTurn: (turn) => set({ turn: ((Math.round(turn) % 180) + 180) % 180 }),
}));

type MapState = {
  layer: Layer;
  land: Land;
  turbine: MapTurbine;
  /** Use each country's own financing cost in the LCOE. */
  financed: boolean;
  costs: Costs;
  set: (patch: Partial<Pick<MapState, "layer" | "land" | "turbine" | "financed">>) => void;
  setCosts: (patch: Partial<Costs>) => void;
};

/** Choices of the world map. Starts on the land a developer would pick. */
export const useMapStore = create<MapState>()((set) => ({
  layer: "cf",
  land: "top",
  turbine: "V80",
  financed: false,
  costs: DEFAULT_COSTS,
  set: (patch) => set(patch),
  setCosts: (patch) => set((s) => ({ costs: { ...s.costs, ...patch } })),
}));

type SizeState = {
  place: string;
  mw: number;
  /** MW per km². */
  density: number;
  tower: Tower;
  model: Model;
  /** Where build costs start: estimated for each turbine, or one for all. */
  costBasis: CostBasis;
  /** Build costs moved by hand, $/kW. */
  cost: Partial<Record<SizeId, number>>;
  set: (patch: Partial<Pick<SizeState, "place" | "mw" | "density" | "tower" | "model">>) => void;
  setCostBasis: (basis: CostBasis) => void;
  setCost: (id: SizeId, cost: number) => void;
  resetCosts: () => void;
};

/** Choices of "One big or many small?". */
export const useSizeStore = create<SizeState>()((set) => ({
  place: "huaibong",
  mw: 10,
  density: 5,
  tower: "own",
  model: "NOJ",
  costBasis: "size",
  cost: {},
  set: (patch) => set(patch),
  setCost: (id, cost) => set((s) => ({ cost: { ...s.cost, [id]: cost } })),
  setCostBasis: (costBasis) => set({ costBasis, cost: {} }),
  resetCosts: () => set({ cost: {} }),
}));
