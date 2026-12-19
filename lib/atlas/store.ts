import { create } from "zustand";
import type { Layout, Model } from "./layout";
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
  setWind: (patch: Partial<Wind>) => void;
  setTurbine: (turbine: Turbine) => void;
  setHub: (hub: number) => void;
};

/** Choices of the Wind lab. Starts with the wind at Huai Bong. */
export const useLabStore = create<LabState>()((set) => ({
  wind: { mean: 5.2, k: 2.4, shear: 0.22 },
  turbine: "V80",
  hub: 100,
  setWind: (patch) => set((s) => ({ wind: { ...s.wind, ...patch } })),
  // A bigger rotor may need a taller tower.
  setTurbine: (turbine) => set((s) => ({ turbine: turbine.id, hub: Math.max(s.hub, lowestHub(turbine)) })),
  setHub: (hub) => set({ hub }),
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
