import { create } from "zustand";
import { persist } from "zustand/middleware";
import { centre, type LatLng } from "./sitePolygon";
import { previewCustomTurbine } from "./apiClient";
import type { CableChoice } from "./cables";
import { DEFAULT_GOAL, type Candidate, type Goal } from "./optimizer";
import type { SiteFacts } from "./shore";
import { siteTypeOf, STARTS, USUAL_DEPTH } from "./siteType";
import type { LayoutOption, Location, WindResource, TurbineSelection, TurbineSpec, TurbineCurve, LayoutPoint, SimulateResponse } from "./types";
import type { Terms } from "./finance/cashflow";
import { TURBINE_COSTS } from "./finance/costs";
import type { Currency } from "./finance/money";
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

/** Only what the user changed on the Financial page, so everything else keeps following the design. */
export type FinanceState = {
  currency: Currency;
  terms: Partial<Terms>;
  /** US dollars per unit, by cost line. */
  unitCosts: Record<string, number>;
};

export const DEFAULT_FINANCE: FinanceState = { currency: "USD", terms: {}, unitCosts: {} };

export const DEFAULT_CABLES: CableChoice = { substation: null, onShore: false, grid: null, maxMw: STARTS.land.maxMw };

/** A quote for one turbine model says nothing about another. */
const withoutQuotes = (finance: FinanceState): FinanceState => ({
  ...finance,
  unitCosts: Object.fromEntries(Object.entries(finance.unitCosts).filter(([id]) => !TURBINE_COSTS.includes(id))),
});

export type SiteMode = "point" | "polygon";
/** Let the optimizer propose a farm, or draw one. */
export type DesignMode = "find" | "hand";

type WindCatcherState = {
  location: Location | null;
  /** How the farm's land is given. Single Turbine always uses the pin. */
  siteMode: SiteMode;
  corners: LatLng[];
  designMode: DesignMode;
  goal: Goal;
  /** Every searched turbine. Not saved in the browser. */
  candidates: Candidate[] | null;
  /** Wake settings of that search. Trying others in the simulation keeps it. */
  foundWith: { wakeModel: string; ti: number } | null;
  /** A found design was put into the layout editor. */
  applied: boolean;
  /** Turbine being looked at, when it isn't the recommended one. */
  viewedId: string | null;
  /** Layout picked by hand for that turbine. */
  viewedOption: LayoutOption | null;
  years: number;
  ti: number;
  resource: WindResource | null;
  turbineSelection: TurbineSelection | null;
  turbineDetail: TurbineDetail | null;
  singleResult: SimulateResponse | null;
  farm: FarmState;
  farmResult: SimulateResponse | null;
  selectedFarmTurbineId: number;
  finance: FinanceState;
  cables: CableChoice;
  /** Shore and depth of the site, once looked up. */
  facts: SiteFacts | null;
  /** The water depth was typed, not looked up. */
  depthTyped: boolean;

  /** Moves the costs, turbulence and cable limit to their starting values for the new kind of site. */
  setAtSea: (atSea: boolean) => void;
  setDepth: (depthM: number) => void;
  setFacts: (facts: SiteFacts) => void;
  setCables: (partial: Partial<CableChoice>) => void;
  setFinance: (partial: Partial<FinanceState>) => void;
  setLocation: (location: Location | null) => void;
  setSiteMode: (mode: SiteMode) => void;
  setCorners: (corners: LatLng[]) => void;
  setDesignMode: (mode: DesignMode) => void;
  setGoal: (partial: Partial<Goal>) => void;
  setCandidates: (candidates: Candidate[]) => void;
  /** Adds what the drawn site can hold to one turbine of the search. */
  setSiteLimit: (id: string, limit: Candidate["limit"]) => void;
  applyDesign: (selection: TurbineSelection, detail: TurbineDetail, layout: LayoutPoint[]) => void;
  setViewedId: (id: string | null) => void;
  setViewedOption: (id: string, option: LayoutOption) => void;
  setYears: (years: number) => void;
  setTi: (ti: number) => void;
  setResource: (resource: WindResource | null) => void;
  setTurbine: (selection: TurbineSelection, detail: TurbineDetail) => void;
  setSingleResult: (result: SimulateResponse | null) => void;
  setFarm: (partial: Partial<FarmState>) => void;
  setFarmResult: (result: SimulateResponse | null) => void;
  setSelectedFarmTurbineId: (id: number) => void;
};

const NO_SEARCH = { candidates: null, foundWith: null, applied: false, viewedId: null, viewedOption: null };
/** Goals that only change which of the found layouts wins. */
const CHOICE: (keyof Goal)[] = ["lossLimit", "maxRatio", "capex", "om", "rate", "life", "depthM"];
/** Cable positions are measured from the pin, so they go when it moves. */
const moved = (location: Location | null, s: WindCatcherState) => ({
  location, resource: null, singleResult: null, farmResult: null, depthTyped: false, cables: { ...s.cables, substation: null, grid: null }, ...NO_SEARCH,
});

/** Fixed and floating foundations cost so differently that a quote for one says nothing about the other. */
const deeper = (s: WindCatcherState, depthM: number) => ({
  goal: { ...s.goal, depthM },
  ...(siteTypeOf(depthM) !== siteTypeOf(s.goal.depthM) && { finance: { ...s.finance, unitCosts: {} } }),
});

const quotes = (s: WindCatcherState, next: TurbineDetail) => (s.turbineDetail?.label === next.label ? {} : { finance: withoutQuotes(s.finance) });

/** Open land has no most, so there the farm needs a size. */
const sized = (goal: Goal): Goal => ({ ...goal, targetMw: goal.targetMw ?? DEFAULT_GOAL.targetMw });

/** A custom turbine was saved with its old curve, so it is worked out again. */
function upgraded(s: WindCatcherState): WindCatcherState | Promise<WindCatcherState> {
  const { turbineSelection: selection, turbineDetail: detail } = s;
  if (!selection || !detail || selection.kind === "preset") return s;
  return previewCustomTurbine(selection).then(
    (fresh) => ({ ...s, turbineDetail: { ...detail, ...fresh } }),
    () => ({ ...s, turbineSelection: null, turbineDetail: null }),
  );
}

export const useWindCatcherStore = create<WindCatcherState>()(
  persist(
    (set) => ({
      location: null,
      siteMode: "point",
      corners: [],
      designMode: "find",
      goal: DEFAULT_GOAL,
      ...NO_SEARCH,
      years: 3,
      ti: 0.1,
      resource: null,
      turbineSelection: null,
      turbineDetail: null,
      singleResult: null,
      farm: DEFAULT_FARM_STATE,
      farmResult: null,
      selectedFarmTurbineId: 0,
      finance: DEFAULT_FINANCE,
      cables: DEFAULT_CABLES,
      facts: null,
      depthTyped: false,

      setAtSea: (atSea) =>
        set((s) => {
          const { capex, om, ti, maxMw } = STARTS[atSea ? "sea" : "land"];
          const depthM = atSea ? (s.facts?.depthM ?? USUAL_DEPTH) : null;
          return {
            goal: { ...s.goal, capex, om, depthM }, ti, depthTyped: false, cables: { ...DEFAULT_CABLES, maxMw },
            finance: { ...s.finance, unitCosts: {} }, singleResult: null, farmResult: null, ...NO_SEARCH,
          };
        }),
      setDepth: (depthM) => set((s) => ({ ...deeper(s, depthM), depthTyped: true })),
      setFacts: (facts) => set((s) => ({ facts, ...(s.goal.depthM != null && !s.depthTyped && deeper(s, facts.depthM ?? s.goal.depthM)) })),
      setCables: (partial) =>
        set((s) => {
          const { substation, ...unitCosts } = s.finance.unitCosts;
          // A quote for a platform at sea doesn't fit a substation on land.
          const moved = substation !== undefined && partial.onShore !== undefined && partial.onShore !== s.cables.onShore;
          return { cables: { ...s.cables, ...partial }, ...(moved && { finance: { ...s.finance, unitCosts } }) };
        }),
      setFinance: (partial) => set((s) => ({ finance: { ...s.finance, ...partial } })),
      // A pin placed by hand has left the drawn site.
      setLocation: (location) => set((s) => ({ ...moved(location, s), siteMode: "point", goal: sized(s.goal) })),
      setSiteMode: (siteMode) =>
        set((s) => ({ siteMode, ...(siteMode === "point" && { goal: sized(s.goal), farmResult: null }), ...(siteMode === "polygon" && s.corners.length >= 3 ? moved(centre(s.corners), s) : NO_SEARCH) })),
      setCorners: (corners) => set((s) => ({ corners, ...NO_SEARCH, ...(corners.length >= 3 && moved(centre(corners), s)) })),
      setDesignMode: (designMode) => set({ designMode }),
      setGoal: (partial) =>
        set((s) => ({
          goal: { ...s.goal, ...partial },
          viewedOption: null,
          // The land in the results includes the setback.
          ...(partial.setbackTips !== undefined && { farmResult: null }),
          ...(Object.keys(partial).some((k) => !CHOICE.includes(k as keyof Goal)) && NO_SEARCH),
        })),
      setCandidates: (candidates) =>
        set((s) => ({ ...NO_SEARCH, candidates, foundWith: { wakeModel: s.farm.wakeModel, ti: s.ti } })),
      setSiteLimit: (id, limit) => set((s) => ({ candidates: s.candidates?.map((c) => (c.id === id ? { ...c, limit } : c)) ?? null })),
      applyDesign: (turbineSelection, turbineDetail, layout) =>
        set((s) => ({ turbineSelection, turbineDetail, farm: { ...s.farm, layout }, applied: true, singleResult: null, farmResult: null, ...quotes(s, turbineDetail) })),
      setViewedId: (viewedId) => set({ viewedId, viewedOption: null }),
      setViewedOption: (viewedId, viewedOption) => set({ viewedId, viewedOption }),
      setYears: (years) => set({ years }),
      setTi: (ti) => set({ ti, singleResult: null, farmResult: null }),
      setResource: (resource) => set({ resource }),
      setTurbine: (turbineSelection, turbineDetail) =>
        set((s) => ({ turbineSelection, turbineDetail, singleResult: null, farmResult: null, ...quotes(s, turbineDetail) })),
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
    {
      name: "windcatcher",
      version: 5,
      partialize: (s): WindCatcherState => ({ ...s, ...NO_SEARCH }),
      // Version 1 added air density, version 2 the whole year in place of 30 days,
      // version 3 energy lost by direction, version 4 land used,
      // version 5 longer wakes and better curves for custom turbines.
      migrate: (saved) => upgraded({ ...(saved as WindCatcherState), resource: null, singleResult: null, farmResult: null }),
    }
  )
);
