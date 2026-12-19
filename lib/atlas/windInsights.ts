import { atHeight, capacityFactor, energyMwh, HOURS, specificPower, type Slice, type Turbine, type Wind } from "./wind";

const up = (from: number, to: number) => `${Math.round((to / from - 1) * 100)}%`;

/** Half of the energy comes from the windiest hours; how many are they? */
export function hoursInsight(slices: Slice[]): string {
  const half = energyMwh(slices) / 2;
  let energy = 0;
  let hours = 0;
  let from = 0;
  for (let i = slices.length - 1; i >= 0 && energy < half; i--) {
    energy += slices[i].mwh;
    hours += slices[i].hours;
    from = slices[i].ws;
  }
  const common = slices.reduce((a, b) => (b.hours > a.hours ? b : a)).ws;
  return `The wind blows most often near ${common.toFixed(0)} m/s. Yet half of the year's energy comes from wind above ${from.toFixed(0)} m/s, which blows only ${((100 * hours) / HOURS).toFixed(0)}% of the time.`;
}

/** What one more m/s is worth here and where it is already windy. */
export function speedInsight(ws: number[], turbine: Turbine, mean: number, k: number): string {
  const cf = (v: number) => capacityFactor(ws, turbine, v, k);
  const windy = 10;
  const here = `One more m/s (${mean.toFixed(1)} to ${(mean + 1).toFixed(1)}) gives ${up(cf(mean), cf(mean + 1))} more energy from the same turbine.`;
  if (mean > windy - 2) return `${here} Near full power, extra wind adds less and less.`;
  return `${here} At a windy site the same step, ${windy} to ${windy + 1} m/s, adds ${up(cf(windy), cf(windy + 1))}. Weak-wind sites gain most from small improvements.`;
}

/** The biggest rotor for its generator against the chosen turbine. */
export function rotorInsight(ws: number[], turbines: Turbine[], mean: number, k: number): string {
  const sorted = [...turbines].sort((a, b) => specificPower(a) - specificPower(b));
  const [light, dense] = [sorted[0], sorted[sorted.length - 1]];
  const a = capacityFactor(ws, light, mean, k);
  const b = capacityFactor(ws, dense, mean, k);
  return `In this wind the ${light.name}, with the largest rotor for its power, reaches ${a.toFixed(0)}% against ${b.toFixed(0)}% for the ${dense.name}.`;
}

export function heightInsight(ws: number[], turbine: Turbine, wind: Wind, low: number, high: number): string {
  const gain = (shear: number) => {
    const w = { ...wind, shear };
    const cf = (h: number) => capacityFactor(ws, turbine, atHeight(w, h), wind.k);
    return up(cf(low), cf(high));
  };
  const smooth = 0.08;
  const here = `Raising the hub from ${low} to ${high} m gives ${gain(wind.shear)} more energy here.`;
  if (wind.shear < smooth + 0.04) return `${here} The wind hardly grows with height at this site, so a taller tower buys little.`;
  return `${here} Over open sea, where wind grows little with height, the same step would give about ${gain(smooth)}.`;
}
