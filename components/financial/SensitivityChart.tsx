"use client";

import { useState } from "react";
import { useWidth } from "@/components/atlas/ui";
import { ChartCard, INK, Readout } from "@/components/charts/chartKit";
import { SWING, type Swing } from "@/lib/finance/cashflow";
import { percent } from "@/lib/finance/money";
import { hoverEnd } from "@/lib/pointer";

const LOWER = "#2f73b8";
const HIGHER = "#e28a1e";
const ROW = 40;
const TOP = 22;

/** The owners' return when one input is lower or higher and the rest stay. */
export function SensitivityChart({ swings, base, loan }: { swings: Swing[]; base: number | null; loan: boolean }) {
  const [ref, width] = useWidth(720);
  const [at, setAt] = useState<string | null>(null);
  const what = loan ? "the owners' return" : "the project's return after tax";
  const title = `What changes ${what}`;
  if (base === null) return <ChartCard title={title}><p className="text-sm text-ink-600">There is no return to compare while the money is never earned back.</p></ChartCard>;
  const values = [base, ...swings.flatMap((s) => [s.low, s.high])].filter((v) => v !== null);
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const left = width < 460 ? 84 : 118;
  const inner = width - left - 96;
  const x = (v: number) => left + 48 + ((v - low) / (high - low || 1)) * inner;
  const hovered = swings.find((s) => s.id === at) ?? swings[0];
  const end = (v: number | null) => (v === null ? "no return at all" : percent(v));
  return (
    <ChartCard title={title} hint={`Each input is made ${SWING}% lower, then ${SWING}% higher, while the others stay. The longest bar matters most.`}>
      <ul className="mb-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-700">
        {[[LOWER, `Input ${SWING}% lower`], [HIGHER, `Input ${SWING}% higher`]].map(([color, text]) => (
          <li key={text} className="flex items-center gap-1.5">
            <span aria-hidden className="size-2.5" style={{ background: color }} />
            {text}
          </li>
        ))}
      </ul>
      <div ref={ref}>
        <svg width={width} height={TOP + swings.length * ROW + 4} className="block" role="img" aria-label={swings.map((s) => `${s.label}: ${end(s.low)} when lower, ${end(s.high)} when higher`).join(". ")} {...hoverEnd(() => setAt(null))}>
          <text x={x(base)} y={12} textAnchor="middle" fontSize={11} fontWeight={600} fill={INK.strong}>{`Now ${percent(base)}`}</text>
          {swings.map((s, i) => {
            const y = TOP + i * ROW;
            return (
              <g key={s.id} onPointerEnter={() => setAt(s.id)} onPointerDown={() => setAt(s.id)}>
                <rect x={0} y={y} width={width} height={ROW} fill={at === s.id ? INK.grid : "transparent"} fillOpacity={0.6} />
                <text x={0} y={y + ROW / 2} dy="0.32em" fontSize={width < 460 ? 11 : 12} fill={INK.strong}>{s.label}</text>
                {([[s.low, LOWER], [s.high, HIGHER]] as const).map(([v, color]) => {
                  if (v === null) return null;
                  const [a, b] = [Math.min(x(v), x(base)), Math.max(x(v), x(base))];
                  const below = v < base;
                  return (
                    <g key={color}>
                      <rect x={below ? a : a + 1} y={y + 11} width={Math.max(0, b - a - 1)} height={ROW - 22} rx={2} fill={color} />
                      <text x={below ? a - 5 : b + 5} y={y + ROW / 2} dy="0.32em" textAnchor={below ? "end" : "start"} fontSize={10} fill={INK.text}>{percent(v)}</text>
                    </g>
                  );
                })}
              </g>
            );
          })}
          <line x1={x(base)} x2={x(base)} y1={TOP} y2={TOP + swings.length * ROW} stroke={INK.strong} />
        </svg>
      </div>
      <Readout>{`${hovered.label}: ${SWING}% lower gives ${end(hovered.low)}, ${SWING}% higher gives ${end(hovered.high)}.`}</Readout>
    </ChartCard>
  );
}
