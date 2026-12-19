/** Cost side of the world map, split so one number per country covers every
 * map cell. All money is in 2024 US dollars, before inflation. */

export type Costs = {
  /** Build cost, $/kW. */
  capex: number;
  /** Yearly running cost, $/kW. */
  om: number;
  /** Discount rate above inflation, %. */
  rate: number;
  life: number;
  /** Energy lost to wakes, downtime and cables, %. */
  losses: number;
};

/** Build cost: IRENA's 2024 world average for onshore wind. Running cost: its
 * assumption for most countries outside the OECD (Table A3). Rate: its figure
 * for OECD countries and China without a survey of their own. The losses are
 * our assumption. */
export const DEFAULT_COSTS: Costs = { capex: 1041, om: 38, rate: 5, life: 25, losses: 15 };

/** IRENA's world averages for onshore wind finished in 2024. */
export const IRENA_2024 = { cf: 34, lcoe: 3.4 };

/** US cents × yearly kWh/kW: divide by a cell's delivered output to get its
 * LCOE in cents per kWh. `extra` is added to the discount rate, in points. */
export function costFactor({ capex, om, rate, life }: Costs, extra = 0): number {
  const r = (rate + extra) / 100;
  const worth = r ? (1 - Math.pow(1 + r, -life)) / r : life;
  return (capex / worth + om) * 100;
}
