/** Energy from one turbine: how often each wind speed blows (a Weibull
 * distribution) times what the turbine makes at that speed. */

export type Turbine = { id: string; name: string; diameter: number; hubHeight: number; powerKw: number[] };
export type TurbineFile = { ws: number[]; turbines: Turbine[] };

/** Wind at 100 m, and how it grows with height. */
export type Wind = { mean: number; k: number; shear: number };

export const HOURS = 8760;

/** Lanczos approximation, good to far more digits than shown here. */
export function gamma(z: number): number {
  const g = [676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  const x = z - 1;
  const sum = g.reduce((s, c, i) => s + c / (x + i + 1), 0.99999999999980993);
  const t = x + g.length - 0.5;
  return Math.sqrt(2 * Math.PI) * Math.pow(t, x + 0.5) * Math.exp(-t) * sum;
}

/** Weibull scale A for a mean speed. */
export const scaleFor = (mean: number, k: number) => mean / gamma(1 + 1 / k);

/** Share of the year with wind below u. */
export const below = (u: number, a: number, k: number) => (u <= 0 ? 0 : 1 - Math.exp(-Math.pow(u / a, k)));

/** Mean speed at a height, by the power law. */
export const atHeight = (wind: Wind, height: number) => wind.mean * Math.pow(height / 100, wind.shear);

export const ratedKw = (t: Turbine) => Math.max(...t.powerKw);
/** Rated power per swept area, W/m². Low means a big rotor for its generator. */
export const specificPower = (t: Turbine) => (ratedKw(t) * 1000) / (Math.PI * (t.diameter / 2) ** 2);

export type Slice = { ws: number; hours: number; powerKw: number; mwh: number };

/** The year split by wind speed, in the steps of the power curve. */
export function year(ws: number[], turbine: Turbine, mean: number, k: number): Slice[] {
  const a = scaleFor(mean, k);
  const half = (ws[1] - ws[0]) / 2;
  return ws.map((u, i) => {
    const hours = HOURS * (below(u + half, a, k) - below(u - half, a, k));
    return { ws: u, hours, powerKw: turbine.powerKw[i], mwh: (hours * turbine.powerKw[i]) / 1000 };
  });
}

export const energyMwh = (slices: Slice[]) => slices.reduce((s, x) => s + x.mwh, 0);

/** Capacity factor, %, before wakes and other losses. */
export function capacityFactor(ws: number[], turbine: Turbine, mean: number, k: number): number {
  return (100 * energyMwh(year(ws, turbine, mean, k)) * 1000) / (ratedKw(turbine) * HOURS);
}

/** Lowest hub that keeps the blade tips 20 m off the ground, to the next 5 m. */
export const lowestHub = (t: Turbine) => Math.ceil((t.diameter / 2 + 20) / 5) * 5;
export const HIGHEST_HUB = 160;
