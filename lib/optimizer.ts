/** Picks the farm: for each turbine the least land under the wake loss limit,
 * then the turbine with the cheapest power. The layouts come from the API
 * (farm_optimizer.py); choosing among them here makes the limit instant. */
import { costFactor, DEFAULT_COSTS } from "./atlas/lcoe";
import { buildCost, STUDIED } from "./atlas/turbineCost";
import { distanceText } from "./distances";
import { seaCapex, seaRatio, siteTypeOf } from "./siteType";
import type { LayoutOption, LayoutPattern, SiteLimit, SpacingStudy, TurbineSearch, TurbineSelection, TurbineSpec, WindClass } from "./types";

export type Goal = {
  /** Null on a drawn site means the most it can hold. */
  targetMw: number | null;
  /** Most wake loss accepted, %. */
  lossLimit: number;
  /** Distance to the site edge, in tip heights. */
  setbackTips: number;
  /** Longest side over shortest, on open land. */
  maxRatio: number;
  /** Turbines left out of the search, by id. */
  excluded: string[];
  /** Build cost, $/kW. On land that of a 2.5 MW turbine, and other sizes follow
   * from it; at sea that of fixed foundations, and floating follows. */
  capex: number;
  om: number;
  rate: number;
  life: number;
  /** Water depth, m. Null or missing on land. */
  depthM?: number | null;
};

export const DEFAULT_GOAL: Goal & { targetMw: number } = {
  targetMw: 30,
  lossLimit: 8,
  setbackTips: 1.1,
  maxRatio: 3,
  excluded: [],
  capex: DEFAULT_COSTS.capex,
  om: DEFAULT_COSTS.om,
  rate: DEFAULT_COSTS.rate,
  life: DEFAULT_COSTS.life,
};

export type Entry = { id: string; label: string; selection: TurbineSelection; windClass: WindClass | null };
export type Candidate = Entry & {
  search: TurbineSearch;
  /** The most the drawn site holds, worked out at the wake loss limit `at`, %. */
  limit?: SiteLimit & { at: number };
};

export const PATTERN_NAMES: Record<LayoutPattern, string> = {
  square: "Square grid",
  staggered: "Staggered grid",
  stretched: "Stretched 1.5:1",
  stretched2: "Stretched 2:1",
  row: "Single row",
};

/** Highest yearly mean wind at hub height each IEC class is built for, m/s. */
export const CLASS_LIMIT: Record<WindClass, number> = { I: 10, II: 8.5, III: 7.5 };
/** Costs this close count as equal, and the farm with less land wins. */
const TIE = 1.02;
/** Furthest a whole number of turbines may be from the wanted MW. */
const MW_OFF = 0.1;

export type Problem = "count" | "tooMany" | "noRoom" | "loss" | "wind";
export type Design = {
  id: string;
  candidate: Candidate;
  /** The chosen layout. Over the limit when the problem is "loss"; none when nothing fits. */
  option: LayoutOption | null;
  problem: Problem | null;
  note: string | null;
  netGwh: number;
  /** After wakes, %. */
  cf: number;
  /** US cents per kWh after wakes, before other losses. */
  cost: number;
};

/** Options allowed by the shape rule, which only matters without a drawn site. */
export function allowedOptions(options: LayoutOption[], maxRatio: number, drawn: boolean): LayoutOption[] {
  return drawn ? options : options.filter((o) => o.longM <= maxRatio * o.shortM + 1);
}

const least = <T>(rows: T[], value: (row: T) => number): T | null =>
  rows.reduce<T | null>((best, row) => (best === null || value(row) < value(best) ? row : best), null);

export function chooseOption(options: LayoutOption[], lossLimit: number, fill = false): LayoutOption | null {
  // A farm that fills the site has no land to save, so it takes the most energy.
  if (fill) return least(options, (o) => o.lossPct);
  return least(options.filter((o) => o.lossPct <= lossLimit), (o) => o.landKm2) ?? least(options, (o) => o.lossPct);
}

/** $/kW: on land by size, rotor and tower, at sea by water depth, scaled to the user's average. */
export function capexOf(spec: TurbineSpec, { capex: average, depthM }: Pick<Goal, "capex" | "depthM">): number {
  if (depthM != null) return seaCapex(average, depthM);
  const turbine = { id: "", name: "", diameter: spec.rotorDiameterM, hubHeight: spec.hubHeightM, powerKw: [spec.ratedKw] };
  return (buildCost(turbine, spec.hubHeightM) * average) / DEFAULT_COSTS.capex;
}

export const mwText = (v: number) => `${Number(v.toFixed(1)).toLocaleString("en")} MW`;

function problemOf(c: Candidate, option: LayoutOption | null, goal: Goal, drawn: boolean, pinned: boolean): [Problem, string] | null {
  const { count, mw, options, mostInSite, spec, meanWs } = c.search;
  if (goal.targetMw !== null && Math.abs(mw / goal.targetMw - 1) > MW_OFF) return ["count", `The nearest whole number of turbines gives ${mwText(mw)}.`];
  if (mostInSite !== null)
    return ["noRoom", mostInSite ? `The site holds ${mostInSite} at most, or ${mwText((mostInSite * spec.ratedKw) / 1000)}.` : "The site is too small for even one."];
  if (!options.length) return ["tooMany", `Needs ${count} turbines. The limit is 60.`];
  if (!option) return ["loss", "Every layout is longer than the shape rule allows."];
  if (option.lossPct > goal.lossLimit)
    return ["loss", pinned ? `Loses ${option.lossPct.toFixed(1)}% to wakes, over your limit of ${goal.lossLimit}%.` : `Loses at least ${option.lossPct.toFixed(1)}% to wakes${drawn ? " on this site" : ""}.`];
  if (c.windClass && meanWs > CLASS_LIMIT[c.windClass])
    return ["wind", `Built for a mean wind up to ${CLASS_LIMIT[c.windClass]} m/s; this site has ${meanWs.toFixed(1)} m/s at its hub.`];
  return null;
}

export function design(c: Candidate, goal: Goal, drawn: boolean, pinned?: LayoutOption): Design {
  const { search } = c;
  const option = pinned ?? chooseOption(allowedOptions(search.options, goal.maxRatio, drawn), goal.lossLimit, goal.targetMw === null);
  const [problem, note] = problemOf(c, option, goal, drawn, pinned !== undefined) ?? [null, null];
  const netGwh = option ? search.count * search.oneGwh * (1 - option.lossPct / 100) : 0;
  const perKw = (netGwh * 1000) / search.mw; // kWh per kW
  return {
    id: c.id, candidate: c, option, problem, note, netGwh,
    cf: (100 * perKw) / 8760,
    cost: option ? costFactor({ ...DEFAULT_COSTS, ...costsOf(goal), capex: capexOf(search.spec, goal) }) / perKw : Infinity,
  };
}

const costsOf = ({ om, rate, life, depthM }: Goal) => ({ om: om * seaRatio(siteTypeOf(depthM), "opex"), rate, life });

/** Usable designs first; then cheapest power first, or most energy when the farm fills the site. */
export function rank(candidates: Candidate[], goal: Goal, drawn: boolean): Design[] {
  const worth = goal.targetMw === null ? (d: Design) => -d.netGwh : (d: Design) => d.cost;
  return candidates
    .map((c) => design(c, goal, drawn))
    .sort((a, b) => Number(a.problem !== null) - Number(b.problem !== null) || Number(!a.option) - Number(!b.option) || worth(a) - worth(b));
}

/** Cheapest power, and the least land among equals. A farm that fills the site
 * makes the most energy instead, with the cheapest power among equals. */
export function recommend(designs: Design[], fill = false): Design | null {
  const usable = designs.filter((d) => !d.problem);
  if (fill) {
    const most = Math.max(0, ...usable.map((d) => d.netGwh));
    return least(usable.filter((d) => d.netGwh * TIE >= most), (d) => d.cost);
  }
  const cheapest = least(usable, (d) => d.cost);
  return cheapest && least(usable.filter((d) => d.cost <= cheapest.cost * TIE), (d) => d.option!.landKm2);
}

/** The nearest miss, when no design meets every rule. */
export function closest(designs: Design[]): Design | null {
  return least(designs.filter((d) => d.problem === "loss" && d.option), (d) => d.option!.lossPct);
}

export const km2 = (v: number) => `${v.toFixed(v < 10 ? 2 : 1)} km²`;
export const cents = (v: number) => `${v.toFixed(1)}¢`;
export const patternText = (o: LayoutOption) =>
  o.betweenD === null
    ? `${PATTERN_NAMES[o.pattern].toLowerCase()}, ${o.withinD}D apart`
    : `${PATTERN_NAMES[o.pattern].toLowerCase()}, ${o.withinD.toFixed(1)}D × ${o.betweenD.toFixed(1)}D`;

/** The same with real distances, for a rotor of `diameterM`. */
export const spacingText = (o: LayoutOption, diameterM: number) => {
  const name = PATTERN_NAMES[o.pattern].toLowerCase();
  const within = distanceText(o.withinD * diameterM, diameterM);
  return o.betweenD === null ? `${name}, ${within} apart` : `${name}, ${within} within a row, ${distanceText(o.betweenD * diameterM, diameterM)} between rows`;
};

const share = (v: number) => (v < 0.01 ? "under 1%" : `${Math.round(v * 100)}%`);

/** Closer than this, wake turbulence needs a load check by the turbine maker. */
const CLOSE_D = 5;

/** Why this design won, from the numbers. */
export function reasons(best: Design, designs: Design[], goal: Goal): string[] {
  const usable = designs.filter((d) => !d.problem);
  const out = goal.targetMw === null ? fillReasons(best, usable, goal) : landReasons(best, usable, goal);
  const { withinD, betweenD } = best.option!;
  if (Math.min(withinD, betweenD ?? withinD) < CLOSE_D)
    out.push(`Some turbines stand only ${Math.min(withinD, betweenD ?? withinD).toFixed(1)}D apart. Wakes this close also wear turbines out faster, which is not calculated here, so the maker must approve the spacing.`);
  const { ratedKw } = best.candidate.search.spec;
  if (ratedKw < STUDIED[0] * 1000 || ratedKw > STUDIED[1] * 1005)
    out.push(`The cost study covers ${STUDIED[0]} to ${STUDIED[1]} MW turbines, so this turbine's cost is a rougher guess.`);
  return out;
}

const mwOf = (d: Design) => d.candidate.search.mw;

function fillReasons(best: Design, usable: Design[], goal: Goal): string[] {
  const out: string[] = [];
  const most = least(usable, (d) => -d.netGwh)!;
  const next = least(usable.filter((d) => d.id !== best.id), (d) => -d.netGwh);
  if (most.id !== best.id)
    out.push(`It makes ${share(1 - best.netGwh / most.netGwh)} less energy than ${most.candidate.label}, but its power is ${share(1 - best.cost / most.cost)} cheaper. Energy within 2% counts as equal.`);
  else out.push(next ? `It makes the most energy on this land. The next is ${next.candidate.label}, with ${share(1 - next.netGwh / best.netGwh)} less.` : "It is the only turbine that meets every rule.");
  const biggest = least(usable, (d) => -mwOf(d))!;
  if (mwOf(biggest) > mwOf(best) * 1.005)
    out.push(`${biggest.candidate.label} gives the most MW, ${mwText(mwOf(biggest))}, but makes ${Math.round(biggest.netGwh)} GWh a year against ${Math.round(best.netGwh)}.`);
  out.push(
    isCapped(best.candidate.search.count)
      ? `This page stops at ${MAX_TURBINES} turbines, so the site may hold more than ${mwText(mwOf(best))}.`
      : `About ${mwText(mwOf(best))} is the most this turbine gives here with at most ${goal.lossLimit}% wake loss. This layout loses ${best.option!.lossPct.toFixed(1)}%.`,
  );
  return out;
}

function landReasons(best: Design, usable: Design[], goal: Goal): string[] {
  const cheapest = least(usable, (d) => d.cost)!;
  const out: string[] = [];
  if (cheapest.id !== best.id) {
    out.push(
      `Its power costs ${share(best.cost / cheapest.cost - 1)} more than the cheapest, ${cheapest.candidate.label}, but it needs ${share(1 - best.option!.landKm2 / cheapest.option!.landKm2)} less land. Costs within 2% count as equal.`,
    );
  } else {
    const next = least(usable.filter((d) => d.id !== best.id), (d) => d.cost);
    out.push(
      next
        ? `It makes the cheapest power. The next is ${next.candidate.label}, at ${share(next.cost / best.cost - 1)} more per kWh.`
        : "It is the only turbine that meets every rule.",
    );
  }
  const tightest = least(usable, (d) => d.option!.landKm2)!;
  if (tightest.id !== best.id)
    out.push(`${tightest.candidate.label} would need the least land, ${km2(tightest.option!.landKm2)}, but its power costs ${share(tightest.cost / best.cost - 1)} more.`);
  const loses = `${best.option!.lossPct.toFixed(1)}%`;
  out.push(
    best.candidate.search.options.some((o) => o.landKm2 < best.option!.landKm2 && o.lossPct > goal.lossLimit)
      ? `This layout is the smallest that keeps the wake loss under ${goal.lossLimit}%: it loses ${loses}.`
      : `It loses only ${loses} to wakes. Turbines must stand at least 3 rotor diameters apart, so a higher loss limit would not save land.`,
  );
  return out;
}

// --- what the drawn site can hold ------------------------------------------

/** The page's limit, set by the API. */
export const MAX_TURBINES = 60;
export const isCapped = (count: number) => count >= MAX_TURBINES;

/** About how many turbines stay under a wake loss limit, from the numbers that
 * were tried. Exact at the limit they were worked out for. */
export function countUnder({ tried }: SiteLimit, lossLimit: number): number {
  const under = tried.filter((t) => t.lossPct <= lossLimit).at(-1);
  if (!under) return 0;
  const over = tried.find((t) => t.count > under.count);
  if (!over) return under.count;
  const part = (lossLimit - under.lossPct) / (over.lossPct - under.lossPct);
  return Math.min(over.count - 1, under.count + Math.floor(part * (over.count - under.count)));
}

export type Most = { candidate: Candidate; count: number; mw: number; /** Energy a year after wakes. */ gwh: number };

/** The farm that fills the site, by the same rule as a search with the MW left
 * blank. Null until every turbine has been worked out. */
export function siteMost(candidates: Candidate[], goal: Goal): { pick: Most | null; biggest: Most | null; fitsMw: number } | null {
  if (!candidates.length || candidates.some((c) => !c.limit)) return null;
  const usable = candidates.filter((c) => !c.windClass || c.search.meanWs <= CLASS_LIMIT[c.windClass]);
  const farms = usable.flatMap((candidate) => {
    const { limit, search } = candidate;
    const count = countUnder(limit!, goal.lossLimit);
    if (!count) return [];
    // The loss is at most the limit; the exact one hardly changes the order.
    const loss = limit!.tried.find((t) => t.count === count)?.lossPct ?? goal.lossLimit;
    const perKw = (search.oneGwh * 1e6 * (1 - loss / 100)) / limit!.ratedKw;
    const cost = costFactor({ ...DEFAULT_COSTS, ...costsOf(goal), capex: capexOf(search.spec, goal) }) / perKw;
    return [{ candidate, count, mw: (count * limit!.ratedKw) / 1000, gwh: count * search.oneGwh * (1 - loss / 100), cost }];
  });
  const most = Math.max(0, ...farms.map((f) => f.gwh));
  return {
    pick: least(farms.filter((f) => f.gwh * TIE >= most), (f) => f.cost),
    biggest: least(farms, (f) => -f.mw),
    fitsMw: Math.max(0, ...usable.map((c) => (c.limit!.fits * c.limit!.ratedKw) / 1000)),
  };
}

const atMost = ({ count, mw }: Most) => (isCapped(count) ? `at least ${mwText(mw)} (this page stops at ${MAX_TURBINES} turbines)` : `about ${mwText(mw)}`);

export type Advice = { text: string; /** Offer to fill the site. */ fill: boolean; /** Wake loss limit that would let the wanted MW fit, %. */ accept: number | null };

/** How the wanted MW compares with what the drawn site can hold. */
export function siteAdvice(designs: Design[], best: Design | null, goal: Goal): Advice | null {
  const most = siteMost(designs.map((d) => d.candidate), goal);
  if (!most || goal.targetMw === null) return null;
  const { pick, biggest, fitsMw } = most;
  const under = `under ${goal.lossLimit}% wake loss`;
  const want = mwText(goal.targetMw);
  const gwh = (m: Most) => Math.round(m.gwh);
  if (!pick || !biggest) return { text: fitsMw ? `No turbine meets every rule on this land ${under}.` : "This land is too small for even one of these turbines with the setback in Step 2.", fill: false, accept: null };
  const other = biggest.mw > pick.mw * 1.005 ? ` More MW is possible, ${atMost(biggest)} with ${biggest.candidate.label}, but ${gwh(biggest) < gwh(pick) ? `that makes only ${gwh(biggest)} GWh a year against ${gwh(pick)}` : "its power costs more"}.` : "";
  const gives = Math.round(best?.netGwh ?? 0);
  const ceiling = `${atMost(pick)} with ${pick.candidate.label}, ${under}`;
  if (best) {
    if (goal.targetMw < pick.mw * (1 - MW_OFF)) return { text: `Your ${want} uses part of this site. It could hold ${ceiling}.${other}`, fill: true, accept: null };
    // Bigger generators on the same land are not always more energy.
    if (goal.targetMw > pick.mw * (1 + MW_OFF) && gives * TIE < gwh(pick))
      return { text: `${want} fits, but fewer MW would make more energy here: ${atMost(pick)} with ${pick.candidate.label} gives about ${gwh(pick)} GWh a year, against ${gives}.`, fill: true, accept: null };
    return { text: `${want} is close to the most this site can hold ${under}.${other}`, fill: false, accept: null };
  }
  const near = closest(designs);
  if (near) {
    const accept = Math.ceil(near.option!.lossPct * 2) / 2;
    return { text: `${want} fits only by losing ${near.option!.lossPct.toFixed(1)}% to wakes. This site can hold ${ceiling}.${other}`, fill: true, accept: accept <= 20 ? accept : null };
  }
  if (designs.some((d) => d.problem === "noRoom"))
    return { text: `This site can't hold ${want}, even with turbines 3 rotor diameters apart. It can hold ${ceiling}.${other}`, fill: true, accept: null };
  return { text: `No turbine here comes close to ${want} in whole turbines and meets every rule. This site can hold ${ceiling}.${other}`, fill: true, accept: null };
}

/** What a higher wake loss limit brings, for one turbine. */
export function capacityInsight(limit: SiteLimit, lossLimit: number): string {
  const mw = (at: number) => (countUnder(limit, at) * limit.ratedKw) / 1000;
  const up = Math.min(20, lossLimit + 2);
  const [now, more] = [mw(lossLimit), mw(up)];
  if (isCapped(countUnder(limit, lossLimit))) return `At ${lossLimit}% this farm reaches the ${MAX_TURBINES} turbines this page handles, so the land may hold more.`;
  return more > now
    ? `Accepting ${up}% instead of ${lossLimit}% would fit about ${mwText(more - now)} more, but every turbine would make a little less.`
    : `Accepting ${up}% instead of ${lossLimit}% would not fit another turbine.`;
}

// --- sensitivity -------------------------------------------------------------

export const PATTERNS = Object.keys(PATTERN_NAMES) as LayoutPattern[];
/** Checked for colour blindness on white with the dataviz validator. */
export const PATTERN_COLOR: Record<LayoutPattern, string> = {
  square: "#1ca89c", staggered: "#2f73b8", stretched: "#e28a1e", stretched2: "#8a5cc2", row: "#b3462f",
};

const points = (v: number) => `${v.toFixed(1)} points`;

/** What more land buys, from the layout on screen to the widest of its type. */
export function landInsight(d: Design, options: LayoutOption[]): string {
  const own = options.filter((o) => o.pattern === d.option!.pattern);
  const widest = own[own.length - 1];
  const alone = d.candidate.search.count * d.candidate.search.oneGwh;
  if (widest === d.option || !widest) return "No wider layout of this type was found.";
  const gain = (alone * (d.option!.lossPct - widest.lossPct)) / 100;
  return `Going from ${d.option!.spacingD}D to ${widest.spacingD}D would add ${gain.toFixed(1)} GWh a year (${((100 * gain) / d.netGwh).toFixed(1)}%), but needs ${(widest.landKm2 / d.option!.landKm2).toFixed(1)} times the land.`;
}

/** How the gain from each extra diameter shrinks. */
export function spacingInsight(option: LayoutOption, options: LayoutOption[]): string {
  const own = options.filter((o) => o.pattern === option.pattern);
  const at = (s: number) => own.find((o) => o.spacingD === s);
  const [first, last] = [own[0], own[own.length - 1]];
  const [next, before] = [first && at(first.spacingD + 1), last && at(last.spacingD - 1)];
  if (!next || !before || before.spacingD <= first.spacingD) return "There are too few spacings here to show a trend.";
  return `Each extra diameter helps less than the one before: ${first.spacingD}D to ${next.spacingD}D saves ${points(first.lossPct - next.lossPct)} of loss, but ${before.spacingD}D to ${last.spacingD}D only ${points(before.lossPct - last.lossPct)}.`;
}

/** Whether another layout type does better at the spacing on screen. */
export function patternInsight(option: LayoutOption, options: LayoutOption[]): string | null {
  const same = options.filter((o) => o.spacingD === option.spacingD);
  if (same.length < 2) return null;
  const best = least(same, (o) => o.lossPct)!;
  const worst = same.reduce((a, b) => (b.lossPct > a.lossPct ? b : a));
  const gap = worst.lossPct - best.lossPct;
  const name = (o: LayoutOption) => PATTERN_NAMES[o.pattern].toLowerCase();
  return gap < 0.5
    ? `At ${option.spacingD}D the layout type hardly matters: all are within ${points(Math.max(gap, 0.1))} once turned to their best angle.`
    : `At ${option.spacingD}D the ${name(best)} loses least (${best.lossPct.toFixed(1)}%) and the ${name(worst)} most (${worst.lossPct.toFixed(1)}%).`;
}

/** Which way to widen first, from the map cell nearest to the layout on screen. */
export function mapInsight(study: SpacingStudy, option: LayoutOption): string {
  const { steps, cells } = study;
  if (!cells || option.betweenD === null) return "";
  const near = (v: number) => Math.min(steps.length - 2, steps.reduce((b, s, i) => (Math.abs(s - v) < Math.abs(steps[b] - v) ? i : b), 0));
  const [b, w] = [near(option.betweenD), near(option.withinD)];
  const [here, rows, along] = [cells[b][w], cells[b + 1][w], cells[b][w + 1]];
  const from = `From ${steps[w]}D within a row and ${steps[b]}D between rows`;
  if (!here || (!rows && !along)) return "This layout already fills the site, so there is no room to widen it.";
  if (!rows || !along) return `${from}, the site has room to widen only ${rows ? "between rows" : "within a row"}.`;
  // Compare by land, because a step one way can cost more of it.
  const value = (c: { lossPct: number; landKm2: number }) => (here.lossPct - c.lossPct) / Math.max(c.landKm2 - here.landKm2, 1e-6);
  const [first, second] = value(rows) >= value(along) ? ["between rows", "within a row"] : ["within a row", "between rows"];
  return `${from}, one more diameter between rows saves ${points(here.lossPct - rows.lossPct)} and one more within a row ${points(here.lossPct - along.lossPct)}. ${
    Math.abs(value(rows) / value(along) - 1) < 0.1 ? "For the same land, both help about equally." : `For the same land, widening ${first} helps more than ${second}.`
  }`;
}

export function turnInsight(turns: SpacingStudy["turns"]): string {
  const known = turns.filter((t): t is { turnDeg: number; lossPct: number } => t.lossPct !== null);
  const best = least(known, (t) => t.lossPct);
  if (!best) return "";
  const worst = known.reduce((a, b) => (b.lossPct > a.lossPct ? b : a));
  const gap = worst.lossPct - best.lossPct;
  if (gap < 0.5) return `The angle hardly matters here: the loss stays near ${best.lossPct.toFixed(1)}%.`;
  const missing = turns.length - known.length;
  return `The same farm loses ${best.lossPct.toFixed(1)}% turned ${best.turnDeg}° and ${worst.lossPct.toFixed(1)}% turned ${worst.turnDeg}°. Choosing the angle costs no land.${missing ? " Gaps are angles that don't fit the site." : ""}`;
}

export const LIMITS = [4, 6, 8, 10, 12];
export type LimitRow = { limit: number; best: Design | null };

/** The recommendation under other wake loss limits. */
export const byLimit = (candidates: Candidate[], goal: Goal & { targetMw: number }, drawn: boolean): LimitRow[] =>
  LIMITS.map((limit) => ({ limit, best: recommend(rank(candidates, { ...goal, lossLimit: limit }, drawn)) }));

/** Over which limits the turbine stays the one chosen at `limit`. */
function sameAround(found: { limit: number; best: Design }[], limit: number): string {
  const now = found.reduce((a, b) => (Math.abs(b.limit - limit) < Math.abs(a.limit - limit) ? b : a));
  const same = found.filter((r) => r.best.id === now.best.id).map((r) => `${r.limit}%`);
  const others = found.filter((r) => r.best.id !== now.best.id).map((r) => `${r.limit}%`);
  const list = (v: string[]) => new Intl.ListFormat("en").format(v);
  return `${now.best.candidate.label} is the best turbine at ${list(same)}. Another turbine wins at ${list(others)}.`;
}

export function limitInsight(rows: LimitRow[], limit: number): string {
  const found = rows.filter((r): r is { limit: number; best: Design } => r.best !== null);
  if (found.length < 2) return "Too few limits can be met here to compare.";
  const [first, last] = [found[0], found[found.length - 1]];
  const [a, b] = [first.best.option!.landKm2, last.best.option!.landKm2];
  const one = new Set(found.map((r) => r.best.id)).size === 1;
  if (one && Math.abs(a / b - 1) < 0.01) return `The answer is the same from ${first.limit}% to ${last.limit}%, so it doesn't hang on the limit you chose.`;
  return one
    ? `The same turbine wins at every limit. Only the land changes, from ${km2(a)} at ${first.limit}% to ${km2(b)} at ${last.limit}%.`
    : sameAround(found, limit);
}
