/** Yearly cash flow of a wind farm, in US dollars of each year (with
 * inflation). Everything is built in year 0 and sold from year 1. The Excel
 * export (financial_workbook.py) repeats these steps as formulas. */
import type { Goal } from "@/lib/optimizer";

export type Level = 50 | 75 | 90;
/** Standard deviations below the middle estimate. */
const BELOW: Record<Level, number> = { 50: 0, 75: 0.6745, 90: 1.2816 };

export type Terms = {
  /** Downtime, cables and other losses after wakes, %. */
  losses: number;
  /** Energy lost to ageing each year, %. */
  ageing: number;
  /** Standard deviation of the long-term yearly energy, %. */
  uncertainty: number;
  level: Level;
  /** Baht per kWh in year 1, and its rise each year, %. */
  price: number;
  priceRise: number;
  /** Payment to the Power Development Fund, baht per kWh. */
  fund: number;
  /** Baht per US dollar. */
  fx: number;
  inflation: number;
  /** Return wanted on the whole project, with inflation, %. */
  discount: number;
  life: number;
  tax: number;
  holiday: number;
  /** Years over which the build cost is written off. */
  writeOff: number;
  /** Share of the build cost that is borrowed, %. */
  loan: number;
  loanRate: number;
  loanYears: number;
};

const INFLATION = 2;

/** Starting values. The discount rate and lifetime follow the farm page, whose rate is without inflation. */
export function defaultTerms(goal: Pick<Goal, "rate" | "life">, inflation = INFLATION): Terms {
  const discount = ((1 + goal.rate / 100) * (1 + inflation / 100) - 1) * 100;
  return {
    losses: 8, ageing: 0.5, uncertainty: 10, level: 50,
    price: 3.1014, priceRise: 0, fund: 0.01, fx: 34,
    inflation, discount: Number(discount.toFixed(1)), life: goal.life,
    tax: 20, holiday: 8, writeOff: 20,
    loan: 70, loanRate: 5.5, loanYears: 15,
  };
}

export type Project = Terms & { /** After wakes. */ aepGwh: number; capex: number; /** In today's money. */ opex: number };

export type Year = {
  year: number;
  mwh: number;
  revenue: number;
  opex: number;
  writeOff: number;
  /** Cash of the project without its loan, after tax. */
  tax: number;
  project: number;
  projectSum: number;
  /** The owners' side, after the loan. */
  interest: number;
  repaid: number;
  ownerTax: number;
  owner: number;
  ownerSum: number;
  /** Cash for the loan over what is due; null without a payment. */
  cover: number | null;
};

export type Returns = {
  years: Year[];
  /** Energy sold in year 1. */
  firstGwh: number;
  borrowed: number;
  equity: number;
  irrBeforeTax: number | null;
  irr: number | null;
  ownerIrr: number | null;
  npv: number;
  /** Flat price that covers all costs before tax, $ per kWh, with inflation. */
  lcoe: number;
  payback: number | null;
  ownerPayback: number | null;
  minCover: number | null;
};

export const npv = (rate: number, flows: number[]) => flows.reduce((sum, v, t) => sum + v / (1 + rate) ** t, 0);

/** Rate at which money out equals money back, found by halving. Null when the flows never earn it back at any rate above -90%. */
export function irr(flows: number[]): number | null {
  if (!flows.some((v) => v < 0) || !flows.some((v) => v > 0)) return null;
  let [low, high] = [-0.9, 1];
  while (npv(high, flows) > 0 && high < 1e4) high *= 2;
  if (npv(low, flows) < 0 || npv(high, flows) > 0) return null;
  for (let i = 0; i < 100; i++) {
    const mid = (low + high) / 2;
    if (npv(mid, flows) > 0) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

/** Years until the running sum reaches zero for good, counting part of the last year. */
function paybackOf(flows: number[]): number | null {
  let sum = 0;
  let at: number | null = null;
  flows.forEach((v, t) => {
    const before = sum;
    sum += v;
    if (sum < 0) at = null;
    else if (at === null) at = before < 0 ? t - 1 - before / v : t;
  });
  return at;
}

export function yearlyMwh(p: Pick<Project, "aepGwh" | "losses" | "uncertainty">, level: Level): number {
  return Math.max(0, p.aepGwh * 1000 * (1 - p.losses / 100) * (1 - (BELOW[level] * p.uncertainty) / 100));
}

export function calculate(p: Project): Returns {
  const borrowed = (p.capex * p.loan) / 100;
  const rate = p.loanRate / 100;
  const loanYears = Math.min(p.loanYears, p.life);
  const payment = rate ? (borrowed * rate) / (1 - (1 + rate) ** -loanYears) : borrowed / loanYears;
  const taxOf = (year: number, profit: number) => (year <= p.holiday ? 0 : (p.tax / 100) * Math.max(0, profit));
  const first = yearlyMwh(p, p.level);

  const years: Year[] = [];
  let owed = borrowed;
  // Past losses that still lower the tax, without and with the loan.
  let [loss, ownerLoss] = [0, 0];
  let [projectSum, ownerSum] = [-p.capex, borrowed - p.capex];
  for (let year = 1; year <= p.life; year++) {
    const mwh = first * (1 - p.ageing / 100) ** (year - 1);
    const revenue = (mwh * 1000 * (p.price * (1 + p.priceRise / 100) ** (year - 1) - p.fund)) / p.fx;
    const opex = p.opex * (1 + p.inflation / 100) ** (year - 1);
    const writeOff = year <= p.writeOff ? p.capex / p.writeOff : 0;
    const cash = revenue - opex;
    const profit = cash - writeOff;
    const tax = taxOf(year, profit - loss);
    loss = Math.max(0, loss - profit);

    const due = year <= loanYears ? payment : 0;
    const interest = owed * rate;
    const repaid = due ? due - interest : 0;
    owed = Math.max(0, owed - repaid);
    const ownerTax = taxOf(year, profit - interest - ownerLoss);
    ownerLoss = Math.max(0, ownerLoss - (profit - interest));

    const owner = cash - ownerTax - due;
    projectSum += cash - tax;
    ownerSum += owner;
    years.push({ year, mwh, revenue, opex, writeOff, tax, project: cash - tax, projectSum, interest, repaid, ownerTax, owner, ownerSum, cover: due > 0 ? (cash - ownerTax) / due : null });
  }

  const d = p.discount / 100;
  const project = [-p.capex, ...years.map((y) => y.project)];
  const owner = [borrowed - p.capex, ...years.map((y) => y.owner)];
  const covers = years.flatMap((y) => (y.cover === null ? [] : [y.cover]));
  const kwh = npv(d, [0, ...years.map((y) => y.mwh * 1000)]);
  return {
    years, borrowed,
    firstGwh: first / 1000,
    equity: p.capex - borrowed,
    irrBeforeTax: irr([-p.capex, ...years.map((y) => y.revenue - y.opex)]),
    irr: irr(project),
    ownerIrr: irr(owner),
    npv: npv(d, project),
    lcoe: kwh > 0 ? npv(d, [p.capex, ...years.map((y) => y.opex)]) / kwh : Infinity,
    payback: paybackOf(project),
    ownerPayback: paybackOf(owner),
    minCover: covers.length ? Math.min(...covers) : null,
  };
}

/** Price in baht per kWh at which the project just earns the discount rate after tax. */
export function breakEvenPrice(p: Project): number | null {
  const value = (price: number) => calculate({ ...p, price }).npv;
  let [low, high] = [0, 1];
  while (value(high) < 0) {
    if (high > 1e4) return null;
    high *= 2;
  }
  for (let i = 0; i < 60; i++) {
    const mid = (low + high) / 2;
    if (value(mid) < 0) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

export type Swing = { id: string; label: string; /** Owners' IRR with the input 20% lower and higher. */ low: number | null; high: number | null };
export const SWING = 20;

/** What each input does to the owners' return, the strongest first. */
export function swings(p: Project): Swing[] {
  const inputs: [keyof Project, string][] = [
    ["price", "Price of power"],
    ["aepGwh", "Energy made"],
    ["capex", "Build cost"],
    ["opex", "Running cost"],
    ...(p.loan > 0 ? ([["loanRate", "Loan interest"]] as [keyof Project, string][]) : []),
  ];
  const at = (key: keyof Project, share: number) => calculate({ ...p, [key]: (p[key] as number) * share }).ownerIrr;
  const size = (s: Swing) => (s.low === null || s.high === null ? Infinity : Math.abs(s.high - s.low));
  return inputs
    .map(([id, label]) => ({ id, label, low: at(id, 1 - SWING / 100), high: at(id, 1 + SWING / 100) }))
    .sort((a, b) => size(b) - size(a) || 0);
}
