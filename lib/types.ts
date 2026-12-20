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
  /** Mean at hub height, kg/m³. */
  airDensity: number;
  sectors: WindSector[];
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
  /** IEC class: how strong a wind the turbine is built for. */
  windClass: WindClass;
  /** False where the curve is unfit for energy estimates. */
  recommend: boolean;
  spec: TurbineSpec;
};
export type WindClass = "I" | "II" | "III";

/** Mirrors backend GET /turbines/<name>. */
export type TurbinePresetDetail = TurbinePreset & { curve: TurbineCurve };

export type WakeModelInfo = { id: string; label: string; description: string };

export type CustomParametricParams = {
  ratedKw: number;
  rotorDiameterM: number;
  hubHeightM: number;
  cutInMs: number;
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

export type DirectionEnergy = { wdDeg: number; aepGwh: number; lostGwh: number };

export type PowerHeatmap = {
  wdDeg: number[];
  wsMs: number[];
  /** [turbineIdx][wdIdx][wsIdx] power, kW. */
  perTurbineKw: number[][][];
};

/** Mirrors backend POST /simulate response. Used for both the
 * Single Turbine page (layout of length 1) and the Wind Farm Design page. */
export type SimulateResponse = {
  farmAepGwh: number;
  farmAepNoWakeGwh: number;
  wakeLossPct: number;
  perTurbine: PerTurbineResult[];
  /** Every 5 degrees, with the energy wakes take. */
  aepByWd: DirectionEnergy[];
  aepByWs: { wsMs: number; aepGwh: number }[];
  powerHeatmap: PowerHeatmap;
  /** Outline around the turbines plus the setback, inside a drawn site. */
  landKm2: number;
  setbackM: number;
  wakeModel: string;
  turbineIntensity: number;
  resource: WindResource;
  /** Only when the request asks for it. */
  siteDetails?: SiteDetails;
};

/** The real hours of several years. Months count from 0, hours are local solar
 * time. Average hours and MWh are scaled so an average year equals the yearly
 * energy; daily power and the duration curve are the plain hours. */
export type SiteDetails = {
  years: number[];
  utcOffsetH: number;
  /** Yearly energy from the Weibull fit over that of the real hours. */
  energyScale: number;
  wind: WindYear;
  farm: PowerYear;
  /** Each turbine; empty when there is only one. */
  turbines: PowerYear[];
  /** Only for a single turbine. */
  duration?: Duration;
  comparison?: TurbineAtSite[];
};

export type WindYear = {
  /** One entry per year, one value per day. */
  daily: { ws: (number | null)[]; wd: (number | null)[] }[];
  /** Upper ends of the speed bands, m/s. The last band has none. */
  speedBands: number[];
  /** [month][16 directions from north][speed band], % of the month's hours. */
  rosePct: number[][][];
  /** The same over all months and speeds. */
  yearRosePct: number[];
  /** [month][hour], m/s: mean, and the speeds 10% and 90% of hours stay under. */
  hourWs: (number | null)[][];
  hourLowWs: (number | null)[][];
  hourHighWs: (number | null)[][];
  yearHourWs: (number | null)[];
};

/** When one turbine, or the whole farm, makes its energy. */
export type PowerYear = {
  /** [month][hour], average kW. */
  hourKw: number[][];
  /** [year][month] */
  monthlyMwh: number[][];
  /** Energy lost to wakes in each month, %. */
  lossPct: number[];
  /** [year][day] */
  dailyKw: (number | null)[][];
};

export type Duration = {
  /** Power reached for at least 0, 1, … 100% of the time. */
  powerKw: number[];
  calmHours: number;
  stormHours: number;
  partHours: number;
  fullHours: number;
};

export type TurbineAtSite = {
  label: string;
  aepGwh: number;
  ratedKw: number;
  hubHeightM: number;
  capacityFactorPct: number;
  chosen: boolean;
};

export type SimulateParams = {
  lat: number;
  lon: number;
  years?: number;
  ti?: number;
  /** Wakes last longer at sea. */
  atSea?: boolean;
  turbine: TurbineSelection;
  layout: LayoutPoint[];
  wakeModel: string;
  siteDetails?: boolean;
  /** Setback around the turbines in tip heights, and the drawn site. Both only for the land used. */
  setbackTips?: number;
  boundary?: LayoutPoint[];
};

/** Mirrors backend POST /flow-map response — a horizontal wake
 * slice at `height` metres (hub height when omitted from the request). */
export type FlowMapResponse = {
  xGrid: number[];
  yGrid: number[];
  wsEff: number[][];
  turbines: { id: number; x: number; y: number }[];
  farmPowerKw: number;
  wakeLossPct: number;
  ws: number;
  wd: number;
  height: number;
};

export type FlowMapParams = {
  lat: number;
  lon: number;
  years?: number;
  ti?: number;
  /** Wakes last longer at sea. */
  atSea?: boolean;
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

export type LayoutPattern = "square" | "staggered" | "stretched" | "stretched2" | "row";

/** One candidate layout, already turned to its best angle. */
export type LayoutOption = {
  pattern: LayoutPattern;
  /** Spacing whose square is the land per turbine, in rotor diameters. */
  spacingD: number;
  withinD: number;
  /** Missing for a single row. */
  betweenD: number | null;
  /** Clockwise from rows running east. */
  turnDeg: number;
  lossPct: number;
  landKm2: number;
  /** Sides of the farm along its rows, setback included. */
  longM: number;
  shortM: number;
  layout: LayoutPoint[];
};

/** Mirrors backend POST /optimize/turbine. */
export type TurbineSearch = {
  spec: TurbineSpec;
  count: number;
  mw: number;
  /** Energy of one turbine alone. */
  oneGwh: number;
  /** Mean wind at hub height, m/s. */
  meanWs: number;
  setbackM: number;
  /** Empty when the farm has over 60 turbines or doesn't fit the site. */
  options: LayoutOption[];
  /** Most turbines the site holds, when the wanted number doesn't fit. */
  mostInSite: number | null;
};

/** Inputs every optimizer request shares. */
export type OptimizerCase = {
  lat: number;
  lon: number;
  years: number;
  ti: number;
  atSea: boolean;
  turbine: TurbineSelection;
  wakeModel: string;
  /** Distance to the site edge, in tip heights. */
  setbackTips: number;
  /** Corners in metres from the pin; leave out for open land. */
  boundary?: LayoutPoint[];
};
export type TurbineSearchParams = OptimizerCase & { targetMw: number };

/** Mirrors backend POST /optimize/limit: the most turbines of one model the drawn site holds. */
export type SiteLimit = {
  /** At the closest spacing, whatever the wakes; 60 can mean more. */
  fits: number;
  /** Under the wake loss limit that was asked for. */
  count: number;
  mw: number;
  ratedKw: number;
  lossPct: number;
  /** Lowest loss found for other numbers of turbines, fewest first. */
  tried: { count: number; lossPct: number }[];
};
export type SiteLimitParams = OptimizerCase & { lossLimit: number };

/** Mirrors backend POST /optimize/spacing. */
export type SpacingStudy = {
  /** Distances tried, in rotor diameters. */
  steps: number[];
  /** [between rows][within a row]; missing cells don't fit the site. None for a single row. */
  cells: ({ lossPct: number; landKm2: number } | null)[][] | null;
  turns: { turnDeg: number; lossPct: number | null }[];
};
export type SpacingParams = OptimizerCase & { pattern: LayoutPattern; spacingD: number; turnDeg: number; count: number };

/** Mirrors backend POST /optimize/improve: one round of moving single turbines. */
export type ImproveRound = { layout: LayoutPoint[]; startLossPct: number; lossPct: number; landKm2: number; tries: number; kept: number };
export type ImproveParams = OptimizerCase & { layout: LayoutPoint[]; home: LayoutPoint[]; wholeSite: boolean; round: number };

/** Mirrors backend POST /optimize/check: wake loss by model, %. */
export type ModelCheck = Record<string, number>;

export type ApiError = { error: string };

/** A saved custom turbine, kept in this browser (see localTurbines.ts). */
export type CustomTurbineProfile = {
  id: number;
  name: string;
  spec: TurbineSelection;
};
