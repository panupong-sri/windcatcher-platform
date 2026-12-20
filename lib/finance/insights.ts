import { breakEvenPrice, calculate, SWING, type Project, type Returns, type Swing } from "./cashflow";
import type { Sheet } from "./costs";
import { percent } from "./money";

/** Lenders usually ask for about this much cash over each payment. Our rule of thumb. */
export const SAFE_COVER = 1.2;

/** What the numbers mean, in a few sentences. */
export function financeInsights(p: Project, r: Returns, capex: Sheet, levers: Swing[]): string[] {
  const out: string[] = [];
  const wanted = `${p.discount}%`;
  const price = breakEvenPrice(p);
  out.push(
    r.irr === null
      ? "The farm never earns back its build cost."
      : r.npv >= 0
        ? `The project earns ${percent(r.irr)} a year after tax, above the ${wanted} you want.`
        : `The project earns ${percent(r.irr)} a year after tax, below the ${wanted} you want.`,
  );
  if (price !== null)
    out.push(
      price <= p.price
        ? `It would still reach ${wanted} if the price fell from ฿${p.price.toFixed(2)} to ฿${price.toFixed(2)} per kWh.`
        : `It needs ฿${price.toFixed(2)} per kWh to reach ${wanted}, ${Math.round((price / p.price - 1) * 100)}% more than your price.`,
    );
  if (r.minCover !== null) {
    const bad = calculate({ ...p, level: 90 }).minCover!;
    const cover = `${bad.toFixed(2)} times`;
    out.push(
      bad >= SAFE_COVER
        ? `Even in the cautious P90 case, the farm makes at least ${cover} what the loan needs each year.`
        : bad >= 1
          ? `In the cautious P90 case the tightest year covers the loan only ${cover}. Lenders usually want about ${SAFE_COVER}, so a smaller loan may be needed.`
          : bad > 0
            ? `In the cautious P90 case the farm can't pay the loan in its tightest year: it makes ${cover} what is due.`
            : "In the cautious P90 case the farm makes no money towards the loan in its tightest year.",
    );
  }
  if (r.ownerIrr !== null && r.irr !== null && p.loan > 0)
    out.push(
      r.ownerIrr > r.irr
        ? `The loan lifts the owners' return from ${percent(r.irr)} to ${percent(r.ownerIrr)}, because the project earns more than the loan costs.`
        : `The loan lowers the owners' return from ${percent(r.irr)} to ${percent(r.ownerIrr)}, because it costs more than the project earns.`,
    );
  const top = levers[0];
  if (top.low !== null && top.high !== null) {
    const points = (Math.abs(top.high - top.low) * 100) / 2;
    out.push(`${top.label} matters most: a ${SWING}% change moves the owners' return by about ${points.toFixed(1)} points.`);
  }
  const turbine = capex.lines.filter((l) => ["rotor", "nacelle", "tower"].includes(l.id)).reduce((sum, l) => sum + l.cost, 0);
  if (capex.total > 0) out.push(`The turbines themselves are ${Math.round((turbine / capex.total) * 100)}% of the build cost, so a maker's quote improves this estimate most.`);
  return out;
}
