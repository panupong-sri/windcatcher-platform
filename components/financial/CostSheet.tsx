"use client";

import { RotateCcw } from "lucide-react";
import { NumberField } from "@/components/farm/optimizer/fields";
import { AnnotatedCard } from "@/components/ui/blueprint";
import { BASIS_UNIT, type Sheet } from "@/lib/finance/costs";
import { money, perDollar, SYMBOL } from "@/lib/finance/money";
import { useFinances } from "@/lib/finance/useFinances";
import { useWindCatcherStore } from "@/lib/store";

const AMOUNT: Record<string, (v: number) => string> = {
  turbine: (v) => `${v} ${v === 1 ? "turbine" : "turbines"}`,
  MW: (v) => `${v.toLocaleString("en", { maximumFractionDigits: 1 })} MW`,
  km: (v) => `${v.toFixed(1)} km`,
  "km²": (v) => `${v.toFixed(2)} km²`,
};

/** Build or running cost, line by line. Unit costs can be typed over. */
export function CostSheet({ sheet, mw, name, per = "", note }: { sheet: Sheet; mw: number; name: string; per?: string; note: string }) {
  const { finance, setFinance } = useWindCatcherStore();
  const fx = useFinances()!.terms.fx;
  const { currency, unitCosts } = finance;
  const rate = perDollar(currency, fx);
  const show = (dollars: number) => money(dollars, currency, fx);
  const reset = (id: string) => setFinance({ unitCosts: Object.fromEntries(Object.entries(unitCosts).filter(([key]) => key !== id)) });
  return (
    <AnnotatedCard accent="wind" className="space-y-4">
      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-paper-300 text-left text-xs text-ink-500 [&>th]:pb-2 [&>th]:font-medium">
              <th>Item</th>
              <th className="px-2 text-right max-sm:hidden">Amount</th>
              <th className="px-2 text-right">{`Cost per unit (${SYMBOL[currency]})`}</th>
              <th className="pl-2 text-right">Total</th>
              <th className="pl-4 text-right max-sm:hidden">Share</th>
            </tr>
          </thead>
          <tbody>
            {sheet.lines.map((l) => (
              <tr key={l.id} className="border-b border-paper-100 [&>td]:py-1.5">
                <td className="pr-2 text-ink-700">
                  {l.label}
                  <span className="block text-xs text-ink-500 sm:hidden">{AMOUNT[BASIS_UNIT[l.by]](l.quantity)}</span>
                </td>
                <td className="px-2 text-right font-mono text-xs whitespace-nowrap text-ink-600 max-sm:hidden">{AMOUNT[BASIS_UNIT[l.by]](l.quantity)}</td>
                <td className="w-40 px-2">
                  <div className="flex items-center justify-end gap-1">
                    {l.own && (
                      <button type="button" onClick={() => reset(l.id)} className="shrink-0 p-1 text-ink-500 hover:text-wind-700" aria-label={`Reset ${l.label} to the estimate`} title="Back to the estimate">
                        <RotateCcw className="size-3.5" />
                      </button>
                    )}
                    <div className="w-28">
                      <NumberField
                        bare
                        label={`${l.label}: cost per ${BASIS_UNIT[l.by]} in ${currency === "USD" ? "dollars" : "baht"}`}
                        value={Math.round(l.unitCost * rate)}
                        min={0}
                        max={1e10}
                        onChange={(v) => setFinance({ unitCosts: { ...unitCosts, [l.id]: v / rate } })}
                      />
                    </div>
                  </div>
                </td>
                <td className="pl-2 text-right font-mono text-xs whitespace-nowrap text-ink-900">{show(l.cost)}</td>
                <td className="pl-4 max-sm:hidden">
                  <div className="flex items-center justify-end gap-2">
                    <span aria-hidden className="h-1.5 w-16 bg-paper-100">
                      <span className="block h-full bg-wind-500" style={{ width: `${sheet.total ? (100 * l.cost) / sheet.total : 0}%` }} />
                    </span>
                    <span className="w-9 text-right font-mono text-xs text-ink-600">{`${sheet.total ? Math.round((100 * l.cost) / sheet.total) : 0}%`}</span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-semibold text-ink-900 [&>*]:pt-3">
              <th scope="row" className="text-left">{`${name}${per}`}</th>
              <td className="max-sm:hidden" />
              <td className="px-2 text-right font-mono text-xs font-normal text-ink-600">{`${SYMBOL[currency]}${Math.round((sheet.total * rate) / (mw * 1000)).toLocaleString("en")} per kW`}</td>
              <td className="pl-2 text-right font-mono whitespace-nowrap">{show(sheet.total)}</td>
              <td className="max-sm:hidden" />
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="text-xs text-ink-600">{note}</p>
    </AnnotatedCard>
  );
}
