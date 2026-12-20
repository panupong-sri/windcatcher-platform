"use client";

import { useState } from "react";
import { useWidth } from "@/components/atlas/ui";
import { ChartCard, INK, Readout, ticksTo } from "@/components/charts/chartKit";
import { makeColorFn } from "@/lib/colorRamp";
import { km2, mapInsight, turnInsight } from "@/lib/optimizer";
import { hoverEnd } from "@/lib/pointer";
import type { LayoutOption, SpacingStudy } from "@/lib/types";

const color = makeColorFn();
const CELL_H = 26;
const LEFT = 40;

/** Wake loss for every mix of distance within a row and between rows. */
export function SpacingMap({ study, option, limit, drawn }: { study: SpacingStudy; option: LayoutOption; limit: number; drawn: boolean }) {
  const [ref, width] = useWidth(480);
  const [at, setAt] = useState<[number, number] | null>(null);
  const { steps } = study;
  const cells = study.cells!;
  const known = cells.flat().filter((c) => c !== null).map((c) => c.lossPct);
  const [low, high] = [Math.min(...known), Math.max(...known)];
  const w = (width - LEFT) / steps.length;
  const n = steps.length;
  const part = (v: number) => (v - low) / (high - low || 1);
  // Where the layout on screen sits, between the cell centres.
  const spot = (v: number) => v - steps[0] + 0.5;
  const here = at && cells[at[0]][at[1]];
  return (
    <ChartCard
      title="Spacing within a row and between rows"
      hint={`Wake loss in %, darker for more. ${drawn ? `The farm stays turned ${option.turnDeg}°. Empty cells don't fit the site.` : "Each cell stands at its own best angle."} The ring is the layout on screen.`}
    >
      <div ref={ref}>
        <svg width={width} height={n * CELL_H + 34} role="img" aria-label={mapInsight(study, option)} className="block" {...hoverEnd(() => setAt(null))}>
          {steps.map((_, i) => {
            const b = n - 1 - i; // widest between rows on top
            return (
              <g key={b} transform={`translate(${LEFT},${i * CELL_H})`}>
                <text x={-6} y={CELL_H / 2} textAnchor="end" dominantBaseline="central" fontSize={10} fill={INK.text}>{`${steps[b]}D`}</text>
                {cells[b].map((c, j) => (
                  <g key={j} onPointerEnter={() => setAt([b, j])} onPointerDown={() => setAt([b, j])}>
                    <rect
                      x={j * w + 1}
                      y={1}
                      width={Math.max(w - 2, 1)}
                      height={CELL_H - 2}
                      fill={c ? `rgb(${color(part(c.lossPct)).join(",")})` : "#fff"}
                      stroke={at?.[0] === b && at[1] === j ? INK.strong : c ? "none" : INK.grid}
                      strokeWidth={1.5}
                    />
                    {c && (
                      <text
                        x={(j + 0.5) * w}
                        y={CELL_H / 2}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize={10}
                        fontWeight={c.lossPct <= limit ? 600 : 400}
                        fill={part(c.lossPct) > 0.6 ? "#fff" : INK.strong}
                        pointerEvents="none"
                      >
                        {c.lossPct.toFixed(c.lossPct < 10 ? 1 : 0)}
                      </text>
                    )}
                  </g>
                ))}
              </g>
            );
          })}
          {steps.map((s, j) => (
            <text key={s} x={LEFT + (j + 0.5) * w} y={n * CELL_H + 14} textAnchor="middle" fontSize={10} fill={INK.text}>{`${s}D`}</text>
          ))}
          <text x={LEFT + (n * w) / 2} y={n * CELL_H + 29} textAnchor="middle" fontSize={10} fill={INK.text}>
            Distance within a row (upright: between rows)
          </text>
          {option.betweenD !== null && (
            <circle
              cx={LEFT + Math.min(spot(option.withinD), n - 0.2) * w}
              cy={(n - Math.min(spot(option.betweenD), n - 0.2)) * CELL_H}
              r={13}
              fill="none"
              stroke="#b3462f"
              strokeWidth={2}
              pointerEvents="none"
            />
          )}
        </svg>
      </div>
      <Readout>
        {at
          ? here
            ? `${steps[at[1]]}D within a row, ${steps[at[0]]}D between rows: ${here.lossPct.toFixed(1)}% loss on ${km2(here.landKm2)}.`
            : `${steps[at[1]]}D × ${steps[at[0]]}D doesn't fit the site.`
          : `${mapInsight(study, option)} Bold numbers are under your limit.`}
      </Readout>
    </ChartCard>
  );
}

const M = { top: 10, right: 14, bottom: 34, left: 46 };
const H = 208;

/** Wake loss against the angle of the whole farm. */
export function TurnChart({ study, option, limit }: { study: SpacingStudy; option: LayoutOption; limit: number }) {
  const [ref, width] = useWidth(480);
  const [at, setAt] = useState<number | null>(null);
  const { turns } = study;
  const span = turns.length > 180 ? 360 : 180;
  const yt = ticksTo(Math.max(limit, ...turns.map((t) => t.lossPct ?? 0)));
  const iw = width - M.left - M.right;
  const px = (deg: number) => M.left + (deg / span) * iw;
  const py = (v: number) => M.top + (1 - v / yt[yt.length - 1]) * H;
  // Break the line where an angle doesn't fit.
  const line = turns.map((t, i) => (t.lossPct === null ? "" : `${i === 0 || turns[i - 1].lossPct === null ? "M" : "L"}${px(t.turnDeg).toFixed(1)},${py(t.lossPct).toFixed(1)}`)).join("");
  const now = turns.find((t) => t.turnDeg === option.turnDeg);
  const shown = at === null ? null : turns[at];
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const deg = ((e.clientX - e.currentTarget.getBoundingClientRect().left - M.left) / iw) * span;
    setAt(turns.reduce((best, t, i) => (Math.abs(t.turnDeg - deg) < Math.abs(turns[best].turnDeg - deg) ? i : best), 0));
  };
  return (
    <ChartCard title="Turning the farm" hint="Wake loss with the same layout turned clockwise. At 0° the rows run east to west. The dot is the angle on screen.">
      <div ref={ref}>
        <svg width={width} height={M.top + H + M.bottom} role="img" aria-label={turnInsight(turns)} className="block" {...hoverEnd(() => setAt(null), false)} onPointerMove={move} onPointerDown={move}>
          <rect width={width} height={M.top + H + M.bottom} fill="transparent" />
          {yt.map((t) => (
            <g key={t}>
              <line x1={M.left} x2={width - M.right} y1={py(t)} y2={py(t)} stroke={t ? INK.grid : INK.axis} />
              <text x={M.left - 6} y={py(t)} textAnchor="end" dominantBaseline="central" fontSize={10} fill={INK.text}>
                {t}
              </text>
            </g>
          ))}
          {[0, 0.25, 0.5, 0.75, 1].map((f) => (
            <text key={f} x={px(f * span)} y={M.top + H + 14} textAnchor="middle" fontSize={10} fill={INK.text}>{`${f * span}°`}</text>
          ))}
          <text x={M.left + iw / 2} y={M.top + H + 29} textAnchor="middle" fontSize={10} fill={INK.text}>
            Turned clockwise (upright: wake loss, %)
          </text>
          <line x1={M.left} x2={width - M.right} y1={py(limit)} y2={py(limit)} stroke={INK.strong} strokeDasharray="4 3" />
          <path d={line} fill="none" stroke={INK.power} strokeWidth={2} strokeLinejoin="round" />
          <text x={width - M.right} y={py(limit) + (py(limit) < M.top + 12 ? 13 : -5)} textAnchor="end" fontSize={10} fill={INK.strong} stroke="#fff" strokeWidth={3} paintOrder="stroke">{`Your limit, ${limit}%`}</text>
          {now?.lossPct != null && <circle cx={px(now.turnDeg)} cy={py(now.lossPct)} r={6} fill={INK.power} stroke={INK.strong} strokeWidth={2} />}
          {shown?.lossPct != null && <circle cx={px(shown.turnDeg)} cy={py(shown.lossPct)} r={4} fill={INK.power} stroke="#fff" strokeWidth={2} />}
        </svg>
      </div>
      <Readout>{shown ? `Turned ${shown.turnDeg}°: ${shown.lossPct === null ? "doesn't fit the site" : `${shown.lossPct.toFixed(1)}% loss`}.` : turnInsight(turns)}</Readout>
    </ChartCard>
  );
}
