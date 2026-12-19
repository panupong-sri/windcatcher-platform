import { create } from "zustand";
import type { Layout, Model } from "./layout";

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
