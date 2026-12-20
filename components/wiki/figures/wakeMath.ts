/**
 * Client-side re-implementations of the engineering wake models WindCatcher
 * runs through PyWake, for the wiki's interactive figures only. Jensen
 * uses the simulator's own wake decay; the rest are PyWake's defaults for BastankhahGaussian /
 * IEA37SimpleBastankhahGaussian; Larsen (GCL) is not reproduced here. The
 * real simulation always runs server-side in PyWake.
 */
import { TURBINES, WS, type WikiTurbine } from "./turbineData";

export type WakeModelKey = "NOJ" | "Bastankhah" | "IEA37";

export const WAKE_MODELS: { key: WakeModelKey; label: string }[] = [
  { key: "NOJ", label: "Jensen (NOJ)" },
  { key: "Bastankhah", label: "Bastankhah-Gaussian" },
  { key: "IEA37", label: "IEA37 Simple Gaussian" },
];

/** Jensen's wake decay, as JENSEN_DECAY in the backend (pywake_calc.py). */
export const JENSEN_K = { land: 0.075, sea: 0.05 };
const K_GAUSS = 0.0324555;

/**
 * Fractional velocity deficit Δu/u at a point `x` metres downwind and `r`
 * metres off the wake centreline, behind a rotor of diameter `D` operating
 * at thrust coefficient `ct`.
 */
export function wakeDeficit(model: WakeModelKey, ct: number, D: number, x: number, r: number, at: keyof typeof JENSEN_K = "land"): number {
  if (x <= 0) return 0;
  const c = Math.min(Math.max(ct, 0), 0.99);
  if (model === "NOJ") {
    const R = D / 2;
    const Rw = R + JENSEN_K[at] * x;
    return r <= Rw ? (1 - Math.sqrt(1 - c)) * (R / Rw) ** 2 : 0;
  }
  let sigmaD: number;
  if (model === "Bastankhah") {
    const s = Math.sqrt(1 - c);
    const beta = (0.5 * (1 + s)) / s;
    sigmaD = K_GAUSS * (x / D) + 0.2 * Math.sqrt(beta);
  } else {
    sigmaD = K_GAUSS * (x / D) + 1 / Math.sqrt(8);
  }
  const amp = 1 - Math.sqrt(Math.max(0, 1 - c / (8 * sigmaD * sigmaD)));
  const sigma = sigmaD * D;
  return amp * Math.exp(-(r * r) / (2 * sigma * sigma));
}

export function interpCurve(curve: number[], ws: number): number {
  if (ws <= 0) return curve[0];
  const i = ws / 0.5;
  const i0 = Math.floor(i);
  if (i0 >= WS.length - 1) return curve[WS.length - 1];
  const f = i - i0;
  return curve[i0] * (1 - f) + curve[i0 + 1] * f;
}

export const turbineByName = (name: string): WikiTurbine => TURBINES.find((t) => t.name === name) ?? TURBINES[1];

/** Meteorological wd (blowing FROM, clockwise from north) → downwind unit
 * vector in layout space (x = east, y = north); matches lib/windAngle.ts. */
export function downwind(wdDeg: number): [number, number] {
  const r = (wdDeg * Math.PI) / 180;
  return [-Math.sin(r), -Math.cos(r)];
}

export type FarmTurbineState = { x: number; y: number; u: number; ct: number; powerKw: number };

/**
 * Effective hub wind speed at every turbine: process turbines from upwind to
 * downwind, each one's deficit computed at its own (already waked) speed and
 * Ct, combined by root-sum-square (PyWake's SquaredSum default).
 */
export function solveFarm(
  layout: { x: number; y: number }[],
  turbine: WikiTurbine,
  model: WakeModelKey,
  U: number,
  wdDeg: number
): FarmTurbineState[] {
  const [dx, dy] = downwind(wdDeg);
  const order = layout.map((p, i) => ({ i, s: p.x * dx + p.y * dy })).sort((a, b) => a.s - b.s);
  const out: FarmTurbineState[] = layout.map((p) => ({ ...p, u: U, ct: 0, powerKw: 0 }));
  for (const { i } of order) {
    const t = out[i];
    let sq = 0;
    for (const { i: j } of order) {
      if (j === i) break;
      const up = out[j];
      const ex = t.x - up.x;
      const ey = t.y - up.y;
      const xd = ex * dx + ey * dy;
      if (xd <= 0) continue;
      const r = Math.hypot(ex - xd * dx, ey - xd * dy);
      const d = wakeDeficit(model, up.ct, turbine.diameterM, xd, r) * up.u;
      sq += d * d;
    }
    t.u = Math.max(0, U - Math.sqrt(sq));
    t.ct = interpCurve(turbine.ct, t.u);
    t.powerKw = interpCurve(turbine.powerKw, t.u);
  }
  return out;
}

/** Effective wind speed at an arbitrary point given solved turbine states. */
export function fieldSpeed(px: number, py: number, farm: FarmTurbineState[], D: number, model: WakeModelKey, U: number, wdDeg: number): number {
  const [dx, dy] = downwind(wdDeg);
  let sq = 0;
  for (const t of farm) {
    const ex = px - t.x;
    const ey = py - t.y;
    const xd = ex * dx + ey * dy;
    if (xd <= 0) continue;
    const r = Math.hypot(ex - xd * dx, ey - xd * dy);
    const d = wakeDeficit(model, t.ct, D, xd, r) * t.u;
    sq += d * d;
  }
  return Math.max(0, U - Math.sqrt(sq));
}

/** Lanczos Γ(z), used for Weibull moments. */
export function gamma(z: number): number {
  const g = 7;
  const p = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905,
    -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z));
  z -= 1;
  let x = p[0];
  for (let i = 1; i < g + 2; i++) x += p[i] / (z + i);
  const t = z + g + 0.5;
  return Math.sqrt(2 * Math.PI) * Math.pow(t, z + 0.5) * Math.exp(-t) * x;
}

export function weibullPdf(v: number, A: number, k: number): number {
  if (v <= 0) return 0;
  return (k / A) * Math.pow(v / A, k - 1) * Math.exp(-Math.pow(v / A, k));
}

export function weibullCdf(v: number, A: number, k: number): number {
  return v <= 0 ? 0 : 1 - Math.exp(-Math.pow(v / A, k));
}
