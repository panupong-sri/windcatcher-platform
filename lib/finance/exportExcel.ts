import { downloadFinances } from "@/lib/apiClient";
import type { Location } from "@/lib/types";
import type { Returns, Terms, Year } from "./cashflow";
import { SITE_NAMES } from "@/lib/siteType";
import type { FarmDesign, Sheet } from "./costs";
import { perDollar, type Currency } from "./money";

export type Finances = { location: Location; farm: FarmDesign; terms: Terms; capex: Sheet; opex: Sheet; returns: Returns; currency: Currency };

const NOT_MONEY = ["year", "mwh", "cover"];

/** Body of POST /export/financial, with all money in the shown currency. */
export function payload({ location, farm, terms, capex, opex, returns, currency }: Finances) {
  const rate = perDollar(currency, terms.fx);
  const { years, ...r } = returns;
  const shown = (y: Year) => Object.fromEntries(Object.entries(y).map(([k, v]) => [k, NOT_MONEY.includes(k) || v === null ? v : v * rate]));
  const lines = (sheet: Sheet) => sheet.lines.map(({ id, label, by, quantity, unitCost }) => ({ id, label, by, quantity, unitCost: unitCost * rate }));
  const { label, count, mw, aepGwh, wakeLossPct, landKm2, roadKm, type, depthM, cables } = farm;
  return {
    currency, lat: location.lat, lon: location.lon, terms,
    design: {
      label, count, mw, aepGwh, wakeLossPct, landKm2, roadKm, depthM, site: SITE_NAMES[type],
      cableKm: cables.km, circuits: cables.circuits.length, gridKm: cables.gridKm, exports: cables.exports,
    },
    capex: lines(capex),
    opex: lines(opex),
    returns: { ...r, borrowed: r.borrowed * rate, equity: r.equity * rate, npv: r.npv * rate, lcoe: Number.isFinite(r.lcoe) ? r.lcoe * rate : null },
    years: years.map(shown),
  };
}

export async function exportExcel(finances: Finances) {
  const url = URL.createObjectURL(await downloadFinances(payload(finances)));
  const link = Object.assign(document.createElement("a"), { href: url, download: `wind_farm_finances_${new Date().toISOString().slice(0, 10)}.xlsx` });
  document.body.append(link);
  link.click();
  link.remove();
  // Safari still reads the file after the click.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
