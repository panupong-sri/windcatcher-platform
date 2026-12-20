export type Currency = "USD" | "THB";
export const SYMBOL: Record<Currency, string> = { USD: "$", THB: "฿" };
/** Units of the shown currency in one US dollar. */
export const perDollar = (currency: Currency, fx: number) => (currency === "THB" ? fx : 1);

/** "$31.2M", from US dollars. */
export function money(dollars: number, currency: Currency, fx: number): string {
  const v = dollars * perDollar(currency, fx);
  const size = Math.abs(v);
  const [by, unit] = size >= 999.5e6 ? [1e9, "B"] : size >= 999.5e3 ? [1e6, "M"] : size >= 1e3 ? [1e3, "k"] : [1, ""];
  const digits = unit === "B" ? 2 : unit === "M" ? 1 : 0;
  const text = (size / by).toLocaleString("en", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return `${v < 0 && Number(text.replaceAll(",", "")) ? "−" : ""}${SYMBOL[currency]}${text}${unit}`;
}

/** A price per kWh, from US dollars. */
export const perKwh = (dollars: number, currency: Currency, fx: number) =>
  Number.isFinite(dollars) ? `${SYMBOL[currency]}${(dollars * perDollar(currency, fx)).toFixed(currency === "THB" ? 2 : 3)}` : "–";
export const percent = (share: number | null) => (share === null ? "none" : `${(share * 100).toFixed(1).replace("-", "−")}%`);
