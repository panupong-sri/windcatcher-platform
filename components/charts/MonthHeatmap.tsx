"use client";

import { useState } from "react";
import { useWidth } from "@/components/atlas/ui";
import { DEFAULT_RAMP, makeColorFn } from "@/lib/colorRamp";
import { hoverEnd } from "@/lib/pointer";
import { MONTHS } from "@/lib/siteInsight";
import { ChartCard, INK, Readout } from "./chartKit";

const color = makeColorFn();
const ROW = 18;
const LEFT = 34;
const BOTTOM = 20;

/** Months down, hours or directions across, darker for more. */
export function MonthHeatmap({
  title,
  hint,
  data,
  ticks,
  tickAt,
  format,
  describe,
  note,
}: {
  title: string;
  hint: string;
  /** [month][column] */
  data: number[][];
  /** Labels along the bottom, by column. */
  ticks: { at: number; label: string }[];
  /** Hours label the edge between cells, directions the middle of one. */
  tickAt: "edge" | "middle";
  format: (v: number) => string;
  describe: (month: number, column: number) => string;
  note: string;
}) {
  const [ref, width] = useWidth(480);
  const [at, setAt] = useState<{ m: number; c: number } | null>(null);
  const cols = data[0].length;
  const max = Math.max(...data.flat());
  const cell = (width - LEFT) / cols;

  return (
    <ChartCard title={title} hint={hint}>
      <div ref={ref}>
        <svg width={width} height={12 * ROW + BOTTOM} className="block" role="img" aria-label={`${title}. ${note}`} {...hoverEnd(() => setAt(null))}>
          {data.map((row, m) => (
            <g key={m} transform={`translate(${LEFT},${m * ROW})`}>
              <text x={-6} y={ROW / 2} textAnchor="end" dominantBaseline="central" fontSize={10} fill={at?.m === m ? INK.strong : INK.text}>
                {MONTHS[m].slice(0, 3)}
              </text>
              {row.map((v, c) => {
                const on = at?.m === m && at.c === c;
                return (
                  <rect
                    key={c}
                    x={c * cell + 0.5}
                    y={0.5}
                    width={Math.max(cell - 1, 1)}
                    height={ROW - 1}
                    fill={`rgb(${color(max > 0 ? v / max : 0).join(",")})`}
                    stroke={on ? INK.strong : "none"}
                    strokeWidth={1.5}
                    onPointerEnter={() => setAt({ m, c })}
                    onPointerDown={() => setAt({ m, c })}
                  />
                );
              })}
            </g>
          ))}
          {ticks.map(({ at: c, label }) => (
            <text
              key={c}
              x={LEFT + (tickAt === "edge" ? c : c + 0.5) * cell}
              y={12 * ROW + 14}
              textAnchor={tickAt === "edge" && c === 0 ? "start" : tickAt === "edge" && c === cols ? "end" : "middle"}
              fontSize={10}
              fill={INK.text}
            >
              {label}
            </text>
          ))}
        </svg>
      </div>
      <div className="mt-2 flex items-center gap-2 font-mono text-[10px] text-ink-600">
        0
        <span className="h-2 w-24 rounded-full" style={{ background: `linear-gradient(to right, ${DEFAULT_RAMP.join(",")})` }} />
        {format(max)}
      </div>
      <Readout>
        {at ? (
          <>
            {describe(at.m, at.c)}: <strong className="text-ink-900">{format(data[at.m][at.c])}</strong>
          </>
        ) : (
          note
        )}
      </Readout>
    </ChartCard>
  );
}
