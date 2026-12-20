import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Location, WindResource, TurbineSelection, TurbineSpec, TurbineCurve, LayoutPoint, SimulateResponse } from "./types";
import { DEFAULT_GRID_PARAMS, type GridParams } from "./layoutGrid";

export type TurbineDetail = {
  label: string;
  spec: TurbineSpec;
  curve: TurbineCurve;
};

export type FarmState = {
  layout: LayoutPoint[];
  gridParams: GridParams;
  wakeModel: string;
};

export const DEFAULT_FARM_STATE: FarmState = {
  layout: [],
  gridParams: DEFAULT_GRID_PARAMS,
  wakeModel: "NOJ",
};

type WindCatcherState = {
  location: Location | null;
  years: number;
  ti: number;
  resource: WindResource | null;
  turbineSelection: TurbineSelection | null;
  turbineDetail: TurbineDetail | null;
  singleResult: SimulateResponse | null;
  farm: FarmState;
  farmResult: SimulateResponse | null;
  selectedFarmTurbineId: number;

  setLocation: (location: Location | null) => void;
  setYears: (years: number) => void;
  setTi: (ti: number) => void;
  setResource: (resource: WindResource | null) => void;
  setTurbine: (selection: TurbineSelection, detail: TurbineDetail) => void;
  setSingleResult: (result: SimulateResponse | null) => void;
  setFarm: (partial: Partial<FarmState>) => void;
  setFarmResult: (result: SimulateResponse | null) => void;
  setSelectedFarmTurbineId: (id: number) => void;
};

export const useWindCatcherStore = create<WindCatcherState>()(
  persist(
    (set) => ({
      location: null,
      years: 3,
      ti: 0.1,
      resource: null,
      turbineSelection: null,
      turbineDetail: null,
      singleResult: null,
      farm: DEFAULT_FARM_STATE,
      farmResult: null,
      selectedFarmTurbineId: 0,

      setLocation: (location) => set({ location, resource: null, singleResult: null, farmResult: null }),
      setYears: (years) => set({ years }),
      setTi: (ti) => set({ ti, singleResult: null, farmResult: null }),
      setResource: (resource) => set({ resource }),
      setTurbine: (turbineSelection, turbineDetail) =>
        set({ turbineSelection, turbineDetail, singleResult: null, farmResult: null }),
      setSingleResult: (singleResult) => set({ singleResult }),
      // A result must match the design on screen. The grid numbers change
      // nothing until a new grid is generated.
      setFarm: (partial) =>
        set((s) => ({
          farm: { ...s.farm, ...partial },
          ...((partial.layout || partial.wakeModel) && { farmResult: null }),
        })),
      setFarmResult: (farmResult) => set({ farmResult, selectedFarmTurbineId: 0 }),
      setSelectedFarmTurbineId: (selectedFarmTurbineId) => set({ selectedFarmTurbineId }),
    }),
    { name: "windcatcher" }
  )
);
