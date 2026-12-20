import type { Returns } from "@/lib/finance/cashflow";
import { money, type Currency } from "@/lib/finance/money";

export function YearTable({ returns, currency, fx, loan }: { returns: Returns; currency: Currency; fx: number; loan: boolean }) {
  const show = (v: number) => money(v, currency, fx);
  const start = -(returns.borrowed + returns.equity);
  const head = ["Year", "Energy (GWh)", "Income", "Running cost", "Tax", "Project cash", "Running sum", ...(loan ? ["Loan payment", "Tax with loan", "Owners' cash", "Owners' sum", "Loan cover"] : [])];
  const rows = [
    ["0", "", "", "", "", show(start), show(start), ...(loan ? ["", "", show(-returns.equity), show(-returns.equity), ""] : [])],
    ...returns.years.map((y) => [
      `${y.year}`, (y.mwh / 1000).toFixed(1), show(y.revenue), show(y.opex), show(y.tax), show(y.project), show(y.projectSum),
      ...(loan ? [show(y.interest + y.repaid), show(y.ownerTax), show(y.owner), show(y.ownerSum), y.cover === null ? "" : y.cover.toFixed(2)] : []),
    ]),
  ];
  return (
    <details className="border border-paper-200 bg-card p-4">
      <summary className="cursor-pointer text-sm font-medium text-ink-900">Cash flow for every year</summary>
      <div className="mt-3 max-h-[28rem] overflow-auto" tabIndex={0} role="region" aria-label="Cash flow for every year">
        <table className="w-full text-right font-mono text-xs">
          <thead>
            <tr>{head.map((h) => <th key={h} scope="col" className="sticky top-0 bg-card py-2 pl-3 font-medium whitespace-nowrap text-ink-600">{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((cells) => (
              <tr key={cells[0]} className="border-t border-paper-100">
                {cells.map((c, i) => <td key={head[i]} className="py-1 pl-3 whitespace-nowrap text-ink-700">{c}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
