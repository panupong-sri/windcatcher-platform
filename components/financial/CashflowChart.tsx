"use client";

import { useState } from "react";
import { useWidth } from "@/components/atlas/ui";
import { ChartCard, INK, Readout, ticksTo } from "@/components/charts/chartKit";
import type { Returns } from "@/lib/finance/cashflow";
import { money, perDollar, type Currency } from "@/lib/finance/money";
import { hoverEnd } from "@/lib/pointer";

const H = 250;
const M = { top: 14, right: 14, bottom: 34, left: 58 };

/** Running sums of the project and of its owners, year by year. */
export function CashflowChart({ returns, currency, fx, loan }: { returns: Returns; currency: Currency; fx: number; loan: boolean }) {
  const [ref, width] = useWidth(720);
  const [at, setAt] = useState<number | null>(null);
  const { years, borrowed, equity } = returns;
  const series = [
    { name: "Whole project", color: INK.wind, sums: [-(borrowed + equity), ...years.map((y) => y.projectSum)] },
    ...(loan ? [{ name: "Owners, after the loan", color: INK.direction, sums: [-equity, ...years.map((y) => y.ownerSum)] }] : []),
  ];
  const all = series.flatMap((s) => s.sums);
  const [low, high] = [Math.min(0, ...all), Math.max(0, ...all)];
  // Round steps in the currency on screen.
  const rate = perDollar(currency, fx);
  const step = ticksTo(Math.max((high - low) * rate, 1), 5)[1] / rate;
  const from = Math.floor(low / step);
  const ticks = Array.from({ length: Math.ceil(high / step) - from + 1 }, (_, i) => (from + i) * step);
  const iw = width - M.left - M.right;
  const x = (year: number) => M.left + (year / years.length) * iw;
  const y = (v: number) => M.top + (1 - (v - ticks[0]) / (ticks[ticks.length - 1] - ticks[0] || 1)) * H;
  const show = (v: number) => money(v, currency, fx);
  const every = [1, 2, 5, 10].find((n) => (iw / years.length) * n >= 26) ?? 10;
  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const left = e.currentTarget.getBoundingClientRect().left;
    setAt(Math.min(years.length, Math.max(0, Math.round(((e.clientX - left - M.left) / iw) * years.length))));
  };
  const name = (year: number) => (year ? `Year ${year}` : "Year 0, when the farm is built");
  const hovered = at === null || at > years.length ? null : at;
  const year = hovered ? years[hovered - 1] : null;
  return (
    <ChartCard title="Running sum of the cash" hint="All money out and in since the start. Where a line crosses zero, the money has been earned back.">
      <ul className="mb-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-700">
        {series.map((s) => (
          <li key={s.name} className="flex items-center gap-1.5">
            <span aria-hidden className="h-0.5 w-4" style={{ background: s.color }} />
            {s.name}
          </li>
        ))}
      </ul>
      <div ref={ref}>
        <svg
          width={width} height={M.top + H + M.bottom} className="block" role="img"
          aria-label={series.map((s) => `${s.name}: from ${show(s.sums[0])} in year 0 to ${show(s.sums[years.length])} in year ${years.length}`).join(". ")}
          {...hoverEnd(() => setAt(null))}
          onPointerMove={pick}
          onClick={pick as unknown as React.MouseEventHandler<SVGSVGElement>}
        >
          <rect width={width} height={M.top + H + M.bottom} fill="transparent" />
          {ticks.map((t) => (
            <g key={t}>
              <line x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} stroke={t ? INK.grid : INK.strong} />
              <text x={M.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={10} fill={INK.text}>{show(t).replace(/\.0+(?=\D|$)/, "")}</text>
            </g>
          ))}
          {Array.from({ length: years.length + 1 }, (_, i) => i).filter((i) => i % every === 0).map((i) => (
            <text key={i} x={x(i)} y={M.top + H + 15} textAnchor="middle" fontSize={10} fill={INK.text}>{i}</text>
          ))}
          <text x={M.left + iw / 2} y={M.top + H + 30} textAnchor="middle" fontSize={10} fill={INK.text}>Year of operation</text>
          {hovered !== null && <line x1={x(hovered)} x2={x(hovered)} y1={M.top} y2={M.top + H} stroke={INK.axis} />}
          {series.map((s) => (
            <path key={s.name} d={s.sums.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join("")} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" />
          ))}
          {hovered !== null && series.map((s) => <circle key={s.name} cx={x(hovered)} cy={y(s.sums[hovered])} r={4.5} fill={s.color} stroke="#fff" strokeWidth={2} />)}
        </svg>
      </div>
      <Readout>
        {hovered === null
          ? `After ${years.length} years: ${series.map((s) => `${s.name.toLowerCase()} ${show(s.sums[years.length])}`).join("; ")}.`
          : `${name(hovered)}: ${series.map((s) => `${s.name.toLowerCase()} ${show(s.sums[hovered])}`).join("; ")}.${year ? ` That year brings in ${show(year.revenue)} and costs ${show(year.opex)} to run.` : ""}`}
      </Readout>
    </ChartCard>
  );
}
