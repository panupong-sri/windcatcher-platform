"use client";

import { DELIVERED, INK } from "@/lib/atlas/color";
import type { Choice } from "@/lib/atlas/summary";
import { useWidth } from "../ui";

const TOP = 22;
const AXIS = 22;

/** One bar per choice, from its dearer end to its cheaper one. */
export function CostRanges({ base, choices }: { base: number; choices: Choice[] }) {
  const [ref, width] = useWidth(1000);
  const narrow = width < 620;
  const ROW = narrow ? 74 : 58;
  const left = narrow ? 8 : 130;
  const top = Math.max(...choices.map((c) => c.dear));
  const step = top > 40 ? 10 : top > 16 ? 4 : 2;
  const end = Math.ceil(top / step) * step;
  const x = (v: number) => left + (v / end) * (width - left - 48);
  const height = TOP + choices.length * ROW + AXIS;
  return (
    <div ref={ref} className="min-w-0">
      <svg
        width={width}
        height={height}
        role="img"
        className="block"
        aria-label={choices.map((c) => `${c.name}: ${c.dear.toFixed(1)} cents with ${c.from}, ${c.cheap.toFixed(1)} with ${c.to}`).join(". ")}
      >
        {Array.from({ length: end / step + 1 }, (_, i) => i * step).map((v) => (
          <g key={v}>
            <line x1={x(v)} x2={x(v)} y1={TOP} y2={height - AXIS} stroke={v ? INK.grid : INK.axis} />
            <text x={x(v)} y={height - 5} textAnchor={v === 0 && narrow ? "start" : "middle"} fontSize={11} fill={INK.muted} className="font-mono">
              {v}¢
            </text>
          </g>
        ))}
        <line x1={x(base)} x2={x(base)} y1={TOP - 4} y2={height - AXIS} stroke={INK.strong} strokeDasharray="4 4" />
        <text x={x(base)} y={12} textAnchor="middle" fontSize={11} fill={INK.strong}>
          starting farm {base.toFixed(1)}¢
        </text>
        {choices.map((c, i) => {
          const y = TOP + i * ROW + (narrow ? 34 : ROW / 2 - 8);
          const [a, b] = [x(c.cheap), x(c.dear)];
          // Short bars have no room for both names below them.
          const apart = b - a > (c.from.length + c.to.length) * 6.2 + 24;
          const label = { fontSize: 11, fill: INK.text, stroke: INK.surface, strokeWidth: 3, paintOrder: "stroke" as const };
          return (
            <g key={c.id}>
              <text x={narrow ? left : 0} y={narrow ? y - 14 : y} dy={narrow ? 0 : "0.34em"} fontSize={13} fontWeight={600} fill={INK.strong} stroke={INK.surface} strokeWidth={3} paintOrder="stroke">
                {c.name}
              </text>
              <rect x={a} y={y - 7} width={Math.max(2, b - a)} height={14} rx={2} fill={DELIVERED} />
              <text x={a - 8} y={y} dy="0.34em" textAnchor="end" fontSize={12} fill={INK.strong} stroke={INK.surface} strokeWidth={3} paintOrder="stroke" className="font-mono">
                {c.cheap.toFixed(1)}
              </text>
              <text x={b + 8} y={y} dy="0.34em" fontSize={12} fill={INK.strong} stroke={INK.surface} strokeWidth={3} paintOrder="stroke" className="font-mono">
                {c.dear.toFixed(1)}
              </text>
              {apart ? (
                <>
                  <text x={a} y={y + 22} {...label}>{c.to}</text>
                  <text x={b} y={y + 22} textAnchor="end" {...label}>{c.from}</text>
                </>
              ) : (
                <text x={a} y={y + 22} {...label}>
                  {c.to} ← {c.from}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
