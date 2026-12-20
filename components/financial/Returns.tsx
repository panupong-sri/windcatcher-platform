"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { FileSpreadsheet } from "lucide-react";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { Button } from "@/components/ui/button";
import { ApiClientError } from "@/lib/apiClient";
import { breakEvenPrice, swings as swingsOf } from "@/lib/finance/cashflow";
import { exportExcel } from "@/lib/finance/exportExcel";
import { financeInsights, SAFE_COVER } from "@/lib/finance/insights";
import { money, percent, perKwh } from "@/lib/finance/money";
import type { useFinances } from "@/lib/finance/useFinances";
import { CashflowChart } from "./CashflowChart";
import { SensitivityChart } from "./SensitivityChart";
import { YearTable } from "./YearTable";

export function Returns({ finances }: { finances: NonNullable<ReturnType<typeof useFinances>> }) {
  const { project, returns: r, terms, capex, currency } = finances;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { swings, sentences, needed } = useMemo(() => {
    const swings = swingsOf(project);
    return { swings, sentences: financeInsights(project, r, capex, swings), needed: breakEvenPrice(project) };
  }, [project, r, capex]);
  const loan = terms.loan > 0;
  const show = (v: number) => money(v, currency, terms.fx);
  const years = (v: number | null) => (v === null ? `over ${terms.life} years` : `${v.toFixed(1)} years`);

  const main = [
    { label: "Project IRR, after tax", value: percent(r.irr), note: `${percent(r.irrBeforeTax)} before tax. You want ${terms.discount}%.` },
    { label: "Owners' IRR", value: percent(r.ownerIrr), note: loan ? `on ${show(r.equity)} of their own money` : "same as the project: no loan" },
    { label: "Net present value", value: show(r.npv), note: `after tax, at ${terms.discount}% a year` },
    { label: "Cost per kWh (LCOE)", value: perKwh(r.lcoe, currency, terms.fx), note: `before tax. Price: ${perKwh(terms.price / terms.fx, currency, terms.fx)}` },
  ];
  const more = [
    { label: "Payback", value: years(r.payback), note: loan ? `owners: ${years(r.ownerPayback)}` : "after tax" },
    { label: "Break-even price", value: needed === null ? "none" : perKwh(needed / terms.fx, currency, terms.fx), note: `per kWh, to earn ${terms.discount}% after tax` },
    { label: "Loan", value: show(r.borrowed), note: loan ? `${show(r.years[0].interest + r.years[0].repaid)} a year for ${Math.min(terms.loanYears, terms.life)} years` : "no loan" },
    { label: "Lowest loan cover", value: r.minCover === null ? "–" : r.minCover.toFixed(2), note: `cash over payment (DSCR). Lenders want about ${SAFE_COVER} or more.` },
  ];

  async function download() {
    setBusy(true);
    setError(null);
    try {
      await exportExcel(finances);
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "Could not make the Excel file. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {[main, more].map((tiles, i) => (
        <div key={i} className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {tiles.map((t) => (
            <div key={t.label} className="min-w-0 border border-paper-200 bg-card p-4">
              <div className="font-mono text-[11px] tracking-wide text-muted-foreground uppercase">{t.label}</div>
              <div className={`mt-1 font-mono font-semibold text-ink-900 ${i ? "text-lg" : "text-2xl"}`}>{t.value}</div>
              <div className="mt-1 text-xs text-muted-foreground">{t.note}</div>
            </div>
          ))}
        </div>
      ))}
      <AnnotatedCard accent="blueprint">
        <AnnotationLabel className="mb-2 block">What this means</AnnotationLabel>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-700">{sentences.map((s) => <li key={s}>{s}</li>)}</ul>
      </AnnotatedCard>
      <CashflowChart returns={r} currency={currency} fx={terms.fx} loan={loan} />
      <SensitivityChart swings={swings} base={r.ownerIrr} loan={loan} />
      <YearTable returns={r} currency={currency} fx={terms.fx} loan={loan} />
      <AnnotatedCard accent="wind" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-64">
          <p className="text-sm font-medium text-ink-900">Take it to Excel</p>
          <p className="mt-0.5 text-xs text-ink-600">Summary, inputs, CAPEX, OPEX and cash flow sheets with live formulas. Change a yellow cell and the IRR follows.</p>
          {error && <p role="alert" className="mt-2 text-sm text-negative">{error}</p>}
        </div>
        <Button type="button" variant="outline" disabled={busy} onClick={download}>
          <FileSpreadsheet />
          {busy ? "Making the file…" : "Download Excel file"}
        </Button>
      </AnnotatedCard>
      <p className="text-xs text-ink-600">
        {"An early estimate, not a quote or financial advice. Left out: taking the farm down at the end, carbon credits, months, and the 5-year limit on using past tax losses. The cost per kWh differs from the Wind Farm Design page, which leaves out inflation and losses other than wakes. "}
        <Link href="/wiki#w-finance" className="text-blueprint-600 hover:underline">How it is calculated</Link>
      </p>
    </div>
  );
}
