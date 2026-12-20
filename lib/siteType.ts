/** Onshore, or offshore with fixed or floating foundations, and what each changes. */
import { DEFAULT_COSTS } from "./atlas/lcoe";
import { SEA_2024 } from "./atlas/sea";

export type SiteType = "land" | "fixed" | "floating";

/** Deepest water for foundations that stand on the seabed, m. A common rule; the Atlas uses the World Bank's stricter 50 m. */
export const FIXED_LIMIT = 60;
/** Used until the depth is known, m. */
export const USUAL_DEPTH = 30;

/** `depthM` is the water depth, or nothing for a site on land. */
export const siteTypeOf = (depthM: number | null | undefined): SiteType => (depthM == null ? "land" : depthM <= FIXED_LIMIT ? "fixed" : "floating");
export const SITE_NAMES: Record<SiteType, string> = { land: "Onshore", fixed: "Offshore, fixed foundations", floating: "Offshore, floating" };

/** Starting values. Turbulence and the power of one circuit are our assumptions. */
export const STARTS = {
  land: { capex: DEFAULT_COSTS.capex, om: DEFAULT_COSTS.om, ti: 0.1, maxMw: 30 },
  sea: { capex: SEA_2024.capex, om: SEA_2024.om, ti: 0.06, maxMw: 40 },
};
export const startsOf = (depthM: number | null | undefined) => STARTS[depthM == null ? "land" : "sea"];

/** Total build and running cost of NREL's farms at sea, 2023 $/kW (Cost of Wind Energy Review: 2024 Edition, p. 37-41). */
const NREL = { capex: { fixed: 5411, floating: 7349 }, opex: { fixed: 135, floating: 108 } };
/** IRENA's average is for fixed foundations, so floating is scaled from it. */
export const seaRatio = (type: SiteType, of: keyof typeof NREL) => (type === "floating" ? NREL[of].floating / NREL[of].fixed : 1);

/** NREL's foundation and installation cost for fixed foundations, as a share of the total. */
const DEPTH_SHARE = (788 + 284) / NREL.capex.fixed;
/** Depth of NREL's fixed farm, m. */
export const NREL_DEPTH = 34;

/** What depth does to the cost of fixed foundations and their installation, against
 * NREL's 34 m. The slope is a fit to monopile prices (Rosenauer, University of
 * Michigan CSS14-27, p. 9), which scatter widely. */
export const depthFactor = (depthM: number) => (siteTypeOf(depthM) === "fixed" ? Math.exp(0.0182 * (depthM - NREL_DEPTH)) : 1);

/** Build cost at sea, $/kW, from the average for fixed foundations. Every turbine size costs the same. */
export function seaCapex(average: number, depthM: number): number {
  const type = siteTypeOf(depthM);
  return average * seaRatio(type, "capex") * (1 + DEPTH_SHARE * (depthFactor(depthM) - 1));
}
