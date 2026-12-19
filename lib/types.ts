export type Location = { lat: number; lon: number };

export type WindSector = {
  dirDeg: number;
  freqPct: number;
  meanWs: number;
  weibullA: number;
  weibullK: number;
};

/** Mirrors backend GET /resource. */
export type WindResource = {
  hubHeightM: number;
  dataYears: [number, number];
  meanWindSpeed: number;
  weibullA: number;
  weibullK: number;
  shearExponent: number;
  sectors: WindSector[];
  timeseries: {
    timeDays: number[];
    ws: number[];
    wd: number[];
  };
};

export type TurbineSpec = {
  ratedKw: number;
  rotorDiameterM: number;
  hubHeightM: number;
  cutInMs: number;
  ratedMs: number;
  cutOutMs: number;
};

export type TurbineCurve = {
  ws: number[];
  powerKw: number[];
  ct: number[];
};

/** Mirrors backend GET /turbines. */
export type TurbinePreset = {
  name: string;
  label: string;
  description: string;
  spec: TurbineSpec;
};

/** Mirrors backend GET /turbines/<name>. */
export type TurbinePresetDetail = TurbinePreset & { curve: TurbineCurve };

export type WakeModelInfo = { id: string; label: string; description: string };

export type CustomParametricParams = {
  ratedKw: number;
  rotorDiameterM: number;
  hubHeightM: number;
  cutInMs: number;
  ratedMs: number;
  cutOutMs: number;
};

export type CustomTableParams = {
  rotorDiameterM: number;
  hubHeightM: number;
  ws: number[];
  powerKw: number[];
  ct?: number[];
};

/** Discriminated union sent to the backend as the `turbine` field of
 * /simulate and /flow-map. */
export type TurbineSelection =
  | { kind: "preset"; name: string }
  | { kind: "customParametric"; name: string; params: CustomParametricParams }
  | { kind: "customTable"; name: string; params: CustomTableParams };

export type LayoutPoint = { x: number; y: number };

export type PerTurbineResult = {
  id: number;
  x: number;
  y: number;
  aepGwh: number;
  aepNoWakeGwh: number;
  wakeLossPct: number;
};

export type PowerHeatmap = {
  wdDeg: number[];
  wsMs: number[];
  /** [turbineIdx][wdIdx][wsIdx] power, kW. */
  perTurbineKw: number[][][];
};

export type SimTimeseries = {
  timeDays: number[];
  wsAmbient: number[];
  wdAmbient: number[];
  /** [turbineIdx][t] power, kW. */
  perTurbineKw: number[][];
};

/** Mirrors backend POST /simulate response. Used for both the
 * Single Turbine page (layout of length 1) and the Wind Farm Design page. */
export type SimulateResponse = {
  farmAepGwh: number;
  farmAepNoWakeGwh: number;
  wakeLossPct: number;
  perTurbine: PerTurbineResult[];
  aepByWd: { wdDeg: number; aepGwh: number }[];
  aepByWs: { wsMs: number; aepGwh: number }[];
  powerHeatmap: PowerHeatmap;
  timeseries: SimTimeseries;
  wakeModel: string;
  turbineIntensity: number;
  resource: WindResource;
};

export type SimulateParams = {
  lat: number;
  lon: number;
  years?: number;
  ti?: number;
  turbine: TurbineSelection;
  layout: LayoutPoint[];
  wakeModel: string;
};

/** Mirrors backend POST /flow-map response — a horizontal wake
 * slice at `height` metres (hub height when omitted from the request). */
export type FlowMapResponse = {
  xGrid: number[];
  yGrid: number[];
  wsEff: number[][];
  turbines: { id: number; x: number; y: number }[];
  ws: number;
  wd: number;
  height: number;
};

export type FlowMapParams = {
  lat: number;
  lon: number;
  years?: number;
  ti?: number;
  turbine: TurbineSelection;
  layout: LayoutPoint[];
  wakeModel: string;
  ws: number;
  wd: number;
  /** Slice height in metres — omit for hub height. */
  height?: number;
};

/** Mirrors backend POST /flow-volume — the full 3D wake field
 * for one (ws, wd) case. `ratio` is base64 uint8 WS_eff/ws (255 = 1.0) in
 * x-fastest order, index = (iz * ny + iy) * nx + ix, over an axis-aligned
 * layout-space box (x=east, y=north, height 0..zMax). Decode with
 * `decodeFlowVolume()` in flowVolume.ts. */
export type FlowVolumeResponse = {
  nx: number;
  ny: number;
  nz: number;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  zMax: number;
  ratio: string;
  minRatio: number;
  turbines: { id: number; x: number; y: number; wsEff: number; powerKw: number }[];
  freePowerKw: number;
  farmPowerKw: number;
  wakeLossPct: number;
  ws: number;
  wd: number;
};

export type FlowVolumeParams = Omit<FlowMapParams, "height">;

export type ApiError = { error: string };

/** A saved custom turbine, kept in this browser (see localTurbines.ts). */
export type CustomTurbineProfile = {
  id: number;
  name: string;
  spec: TurbineSelection;
};
