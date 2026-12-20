/** What a kW costs to build by turbine size, rotor and tower, $/kW.
 *
 * Size comes from NREL's scaling study of a 150 MW farm (Key et al.,
 * osti.gov 1837954, Figure 2c and 2f), read off its chart to about a point.
 * Rotor and tower come from the price formula in Deutsche WindGuard's 2025
 * survey (p. 12), fitted to turbines of 4 to 7 MW. We use only its slopes. */
import { DEFAULT_COSTS } from "./lcoe";
import { ratedKw, specificPower, type Turbine } from "./wind";

/** Change against a 2.5 MW turbine, %, as [MW, turbine, construction]. */
const NREL: [number, number, number][] = [
  [1.5, 15.6, 6.7], [2, 8.9, 3.6], [2.5, 0, 0], [3.5, -6.2, -1.8], [5, 1.3, 1.8], [6, 21.9, 6.2], [10, 33.5, 25],
];
/** The study's 2018 costs of the turbine and of construction, $/kW. */
const PARTS = [881, 386];
const CURVE = NREL.map(([mw, turbine, construction]) => [mw, (turbine * PARTS[0] + construction * PARTS[1]) / (PARTS[0] + PARTS[1]) / 100]);

/** Turbine sizes the study covers, MW. */
export const STUDIED = [1.5, 10] as const;
/** The study's rotor loading, W/m², and the hub heights it tried, m. */
const LOADING = 230;
const HUBS = [80, 90, 100, 110, 120, 140, 160, 180];
/** WindGuard's slopes, € per kW for each W/m² and each metre of hub, and its average cost of a whole project. */
const PER_LOADING = -1.29;
const PER_METRE = 3.5;
const PROJECT = 1243 + 550;

/** Slider range and step, $/kW. Estimates are rounded to it. */
export const COST = { min: 541, max: 2541, step: 20 };

/** Cost against a 2.5 MW turbine, as a share. Below 1.5 MW the first slope goes on; above 10 MW it stays. */
export function sizeEffect(mw: number): number {
  const at = Math.min(mw, STUDIED[1]);
  const i = Math.max(1, CURVE.findIndex(([m]) => at <= m));
  const [[a, from], [b, to]] = [CURVE[i - 1], CURVE[i]];
  return from + ((to - from) * (at - a)) / (b - a);
}

/** The study's hub for a size: its lowest that keeps the blade tips 15 m up. */
function studyHub(mw: number): number {
  const radius = Math.sqrt((mw * 1e6) / LOADING / Math.PI);
  return HUBS.find((h) => h >= radius + 15) ?? HUBS[HUBS.length - 1];
}

export function buildCost(turbine: Turbine, hub: number): number {
  const mw = ratedKw(turbine) / 1000;
  const shape = (PER_LOADING * (specificPower(turbine) - LOADING) + PER_METRE * (hub - studyHub(mw))) / PROJECT;
  const cost = DEFAULT_COSTS.capex * (1 + sizeEffect(mw) + shape);
  return COST.min + COST.step * Math.round((cost - COST.min) / COST.step);
}

/** German prices in 2025 for turbines 150 to 200 m tall, €/kW with transport, installation and foundation (WindGuard, Figure 3). */
export const GERMANY = [
  { from: 4, to: 5, euro: 1140 },
  { from: 5, to: 6, euro: 1030 },
  { from: 6, to: 7, euro: 1100 },
  { from: 7, to: 8, euro: 990 },
];

export function costInsight(): string {
  const pct = (v: number) => `${Math.round(Math.abs(v) * 100)}%`;
  const last = GERMANY[GERMANY.length - 1];
  return `In NREL's model a kW is cheapest at about 3.5 MW. A 10 MW turbine costs ${pct(sizeEffect(10) - sizeEffect(2.5))} more per kW than a 2.5 MW one, because towers, transport and cranes grow faster than the power. German prices don't show that rise: from ${last.from} MW up, a kW costs ${pct(last.euro / GERMANY[0].euro - 1)} less than at 4 to 5 MW for turbines of similar height.`;
}
