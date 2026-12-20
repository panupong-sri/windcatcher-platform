/** The CAPEX and OPEX sheets. Totals start from the farm page's costs; the
 * split and what each part grows with are set here. All money is in US dollars. */
import { REFERENCE_D, referenceRouteKm, roadKm, type CablePlan } from "@/lib/cables";
import { capexOf, type Goal } from "@/lib/optimizer";
import { depthFactor, seaRatio, siteTypeOf, STARTS, type SiteType } from "@/lib/siteType";
import type { LayoutPoint, TurbineSpec } from "@/lib/types";

/** What a cost grows with. */
export type Basis = "turbine" | "MW" | "roads" | "cables" | "grid" | "export" | "land";
export const BASIS_UNIT: Record<Basis, string> = { turbine: "turbine", MW: "MW", roads: "km", cables: "km", grid: "km", export: "km", land: "km²" };
type Part = { id: string; label: string; by: Basis; perKw: number; /** Fixed foundations at sea cost more in deeper water. */ deep?: boolean };

/** NREL's reference wind farms in 2023 $/kW (Cost of Wind Energy Review: 2024
 * Edition, pages 28, 65 and 68). Only the shares are used. NREL gives cables
 * and substation on land as one figure, 72; splitting it 40 to 32 is our estimate. */
export const CAPEX_PARTS: Record<SiteType, Part[]> = {
  land: [
    { id: "rotor", label: "Rotor: blades and hub", by: "turbine", perKw: 337 },
    { id: "nacelle", label: "Nacelle: gearbox and generator", by: "turbine", perKw: 477 },
    { id: "tower", label: "Tower", by: "turbine", perKw: 276 },
    { id: "transport", label: "Turbine transport", by: "turbine", perKw: 194 },
    { id: "warranty", label: "Turbine warranty", by: "turbine", perKw: 130 },
    { id: "foundation", label: "Foundations", by: "turbine", perKw: 120 },
    { id: "installation", label: "Cranes and installation", by: "turbine", perKw: 100 },
    { id: "roads", label: "Roads and site access", by: "roads", perKw: 47 },
    { id: "cables", label: "Cables between turbines", by: "cables", perKw: 40 },
    { id: "substation", label: "Substation", by: "MW", perKw: 32 },
    { id: "development", label: "Development and engineering", by: "MW", perKw: 36 },
    { id: "management", label: "Project management", by: "MW", perKw: 14 },
    { id: "buildFinance", label: "Interest during construction", by: "MW", perKw: 111 },
    { id: "contingency", label: "Contingency, insurance and permits", by: "MW", perKw: 54 },
  ],
  fixed: seaParts(788, 284, 477, 532, 258, { insurance: 55, removal: 145, finance: 240, contingency: 517, start: 55 }),
  floating: seaParts(2192, 345, 654, 500, 274, { insurance: 74, removal: 184, finance: 319, contingency: 675, start: 74 }),
};

function seaParts(foundation: number, installation: number, cables: number, exported: number, substation: number, soft: Record<"insurance" | "removal" | "finance" | "contingency" | "start", number>): Part[] {
  return [
    { id: "nacelle", label: "Rotor and nacelle", by: "turbine", perKw: 1487 },
    { id: "tower", label: "Tower", by: "turbine", perKw: 283 },
    { id: "foundation", label: foundation > 1000 ? "Floating foundations and mooring" : "Foundations on the seabed", by: "turbine", perKw: foundation, deep: true },
    { id: "installation", label: "Installation at sea", by: "turbine", perKw: installation, deep: true },
    { id: "cables", label: "Subsea cables between turbines", by: "cables", perKw: cables },
    { id: "export", label: "Export cables to shore", by: "export", perKw: exported },
    { id: "substation", label: "Offshore substation and grid connection", by: "MW", perKw: substation },
    { id: "development", label: "Development and management", by: "MW", perKw: 123 },
    { id: "lease", label: "Sea lease", by: "MW", perKw: 167 },
    { id: "buildFinance", label: "Interest during construction", by: "MW", perKw: soft.finance },
    { id: "contingency", label: "Contingency", by: "MW", perKw: soft.contingency },
    { id: "insurance", label: "Insurance and start-up", by: "MW", perKw: soft.insurance + soft.start },
    { id: "removal", label: "Deposit for taking the farm down", by: "MW", perKw: soft.removal },
  ];
}

/** NREL's farm at sea: 600 MW with two export cables (our reading), and its distance to shore, km. */
const EXPORT_KM_PER_MW = { fixed: (2 * 50) / 600, floating: (2 * 36) / 600 };

/** How a yearly running cost splits up. On land our estimate, because IRENA
 * gives only the total; at sea NREL's, page 41. */
export const OPEX_PARTS: Record<SiteType, Part[]> = {
  land: [
    { id: "service", label: "Turbine service and repairs", by: "turbine", perKw: 22 },
    { id: "upkeep", label: "Cable, road and substation upkeep", by: "cables", perKw: 3 },
    { id: "cover", label: "Insurance", by: "MW", perKw: 5 },
    { id: "land", label: "Land rent", by: "land", perKw: 3 },
    { id: "gridUse", label: "Grid fees and own power use", by: "MW", perKw: 2 },
    { id: "admin", label: "Management and monitoring", by: "MW", perKw: 3 },
  ],
  fixed: seaUpkeep(105, 3),
  floating: seaUpkeep(61, 19),
};

function seaUpkeep(ships: number, port: number): Part[] {
  return [
    { id: "ships", label: "Ships and cranes for repairs", by: "turbine", perKw: ships },
    { id: "service", label: "Technicians and spare parts", by: "turbine", perKw: 8 },
    { id: "cover", label: "Insurance", by: "MW", perKw: 19 },
    { id: "admin", label: "Management and port fees", by: "MW", perKw: port },
  ];
}

/** Our estimate for a line on land from the substation to the grid, $/km. */
const GRID_LINE = 150_000;

/** Unit costs that belong to one turbine model. */
export const TURBINE_COSTS = [...Object.values(CAPEX_PARTS), ...Object.values(OPEX_PARTS)].flat().filter((p) => p.by === "turbine").map((p) => p.id);

export type CostLine = { id: string; label: string; by: Basis; quantity: number; unitCost: number; cost: number; /** The user's own unit cost. */ own: boolean };
export type Sheet = { lines: CostLine[]; total: number };

export type FarmDesign = {
  label: string;
  spec: TurbineSpec;
  count: number;
  mw: number;
  /** After wakes, before any other loss. */
  aepGwh: number;
  wakeLossPct: number;
  landKm2: number;
  /** Null on land. */
  depthM: number | null;
  type: SiteType;
  /** Offshore with its substation on the coast. */
  onShore: boolean;
  roadKm: number;
  cables: CablePlan;
};

export function farmDesign(
  label: string, spec: TurbineSpec, layout: LayoutPoint[], result: { farmAepGwh: number; wakeLossPct: number; landKm2: number }, cables: CablePlan, depthM: number | null = null,
): FarmDesign {
  const type = siteTypeOf(depthM);
  return {
    label, spec, cables, depthM, type,
    count: layout.length,
    mw: (layout.length * spec.ratedKw) / 1000,
    aepGwh: result.farmAepGwh,
    wakeLossPct: result.wakeLossPct,
    landKm2: result.landKm2,
    onShore: type !== "land" && cables.exports === 0,
    roadKm: type === "land" ? roadKm(layout, spec.rotorDiameterM) : 0,
  };
}

/** Cost lines whose sum is `perKw` for a farm with the usual amounts of everything. */
function sheet(parts: Part[], perKw: number, farm: FarmDesign, own: Record<string, number>): CostLine[] {
  const all = parts.reduce((sum, p) => sum + p.perKw, 0);
  const d = farm.spec.rotorDiameterM;
  const { cables } = farm;
  const amount: Record<Basis, number> = {
    turbine: farm.count, MW: farm.mw, roads: farm.roadKm, cables: cables.km, grid: cables.gridKm, export: cables.gridKm * cables.exports, land: farm.landKm2,
  };
  const network = referenceRouteKm(farm.count, d);
  const usual: Record<Basis, number> = {
    turbine: farm.count, MW: farm.mw, roads: network, cables: network, grid: 1,
    export: farm.type === "land" ? 1 : EXPORT_KM_PER_MW[farm.type] * farm.mw,
    land: (farm.count * (REFERENCE_D * d) ** 2) / 1e6,
  };
  return parts.map(({ id, label, by, perKw: share, deep }) => {
    const base = ((share / all) * perKw * farm.mw * 1000) / usual[by];
    const unitCost = own[id] ?? (deep ? base * depthFactor(farm.depthM!) : base);
    return { id, label, by, quantity: amount[by], unitCost, cost: unitCost * amount[by], own: id in own };
  });
}

const added = (lines: CostLine[]): Sheet => ({ lines, total: lines.reduce((sum, l) => sum + l.cost, 0) });

export function capexSheet(farm: FarmDesign, goal: Pick<Goal, "capex">, own: Record<string, number> = {}): Sheet {
  const { type, onShore } = farm;
  const perKw = type === "land" ? capexOf(farm.spec, goal) : goal.capex * seaRatio(type, "capex");
  let lines = sheet(CAPEX_PARTS[type], perKw, farm, own);
  if (onShore) {
    // No platform at sea and no export cable: a substation as on land instead.
    const onLand = sheet(CAPEX_PARTS.land, STARTS.land.capex, farm, own).find((l) => l.id === "substation")!;
    lines = lines.filter((l) => l.by !== "export").map((l) => (l.id === "substation" ? onLand : l));
  }
  if (type === "land" || onShore) {
    const unitCost = own.gridLine ?? GRID_LINE;
    const { gridKm } = farm.cables;
    lines.push({ id: "gridLine", label: "Line to the grid", by: "grid", quantity: gridKm, unitCost, cost: unitCost * gridKm, own: "gridLine" in own });
  }
  return added(lines);
}

export const opexSheet = (farm: FarmDesign, goal: Pick<Goal, "om">, own: Record<string, number> = {}): Sheet =>
  added(sheet(OPEX_PARTS[farm.type], goal.om * seaRatio(farm.type, "opex"), farm, own));
