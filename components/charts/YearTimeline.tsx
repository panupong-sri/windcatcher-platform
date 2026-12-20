"use client";

import { useState } from "react";
import { bearing, useWidth } from "@/components/atlas/ui";
import { hoverEnd } from "@/lib/pointer";
import { dateOf, dateText, MONTHS } from "@/lib/siteInsight";
import type { SiteDetails } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ChartCard, INK, Readout, ticksTo } from "./chartKit";

const PLOT = 84;
const GAP = 30;
const M = { top: 18, right: 4, bottom: 18, left: 44 };
const COMPASS = ["N", "E", "S", "W", "N"];

type Days = (number | null)[];
const highest = (all: Days[]) => Math.max(...all.flat().map((v) => v ?? 0));

/** Daily wind speed, direction and power of one year, on one date axis. */
export function YearTimeline({ daily, years }: Pick<SiteDetails, "daily" | "years">) {
  const [ref, width] = useWidth(900);
  const [pick, setPick] = useState(years.length - 1);
  const [day, setDay] = useState<number | null>(null);
  const year = years[pick];
  const { ws, wd, powerKw } = daily[pick];
  const n = ws.length;
  const iw = width - M.left - M.right;
  const x = (d: number) => M.left + ((d + 0.5) / n) * iw;

  // The same scale for every year, so switching shows the real difference.
  const speed = ticksTo(highest(daily.map((d) => d.ws)), 3);
  const power = ticksTo(highest(daily.map((d) => d.powerKw)), 3);
  const panels = [
    { title: "Wind speed, m/s", ticks: speed.map((v) => ({ v, label: `${v}` })) },
    { title: "Wind direction (where it comes from)", ticks: COMPASS.map((label, i) => ({ v: i * 90, label })) },
    { title: "Power, kW", ticks: power.map((v) => ({ v, label: v.toLocaleString("en") })) },
  ].map((p, i) => ({ ...p, top: M.top + i * (PLOT + GAP) }));
  const y = (panel: number, v: number) => panels[panel].top + (1 - v / panels[panel].ticks[panels[panel].ticks.length - 1].v) * PLOT;
  const height = panels[2].top + PLOT + M.bottom;

  function area(panel: number, values: Days) {
    const runs: [number, number][][] = [[]];
    values.forEach((v, d) => (v === null ? runs.push([]) : runs[runs.length - 1].push([x(d), y(panel, v)])));
    return runs.filter((r) => r.length).map((r) => ({
      line: `M${r.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join("L")}`,
      close: `L${r[r.length - 1][0].toFixed(1)},${y(panel, 0)}L${r[0][0].toFixed(1)},${y(panel, 0)}Z`,
    }));
  }

  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    setDay(Math.min(n - 1, Math.max(0, Math.floor(((px - M.left) / iw) * n))));
  };
  const key = (e: React.KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    setDay((d) => Math.min(n - 1, Math.max(0, (d ?? 0) + step)));
  };
  const say = (v: number | null, text: (v: number) => string) => (v === null ? "no data" : text(v));

  return (
    <ChartCard
      title={`The year day by day: ${year}`}
      hint="Average of each day at hub height. All years use the same scale."
      action={
        <div className="flex gap-1.5" role="group" aria-label="Year">
          {years.map((v, i) => (
            <button
              key={v}
              type="button"
              aria-pressed={i === pick}
              onClick={() => setPick(i)}
              className={cn("border px-2 py-0.5 font-mono text-[11px]", i === pick ? "border-wind-500 bg-wind-50 text-wind-700" : "border-paper-200 text-ink-600")}
            >
              {v}
            </button>
          ))}
        </div>
      }
    >
      <div ref={ref}>
        <svg
          width={width}
          height={height}
          className="block"
          role="img"
          tabIndex={0}
          aria-label={`Daily wind speed, direction and power in ${year}. Use the left and right arrow keys to read each day.`}
          {...hoverEnd(() => setDay(null), false)}
          onPointerMove={move}
          onPointerDown={move}
          onKeyDown={key}
        >
          <rect width={width} height={height} fill="transparent" />
          {panels.map((p, i) => (
            <g key={p.title}>
              <text x={M.left} y={p.top - 7} fontSize={10} fill={INK.text}>
                {p.title}
              </text>
              {p.ticks.map(({ v, label }) => (
                <g key={v}>
                  <line x1={M.left} x2={width - M.right} y1={y(i, v)} y2={y(i, v)} stroke={v ? INK.grid : INK.axis} />
                  <text x={M.left - 6} y={y(i, v)} textAnchor="end" dominantBaseline="central" fontSize={10} fill={INK.text}>
                    {label}
                  </text>
                </g>
              ))}
            </g>
          ))}
          {MONTHS.map((name, m) => {
            const start = (Date.UTC(year, m, 1) - dateOf(year, 0).getTime()) / 86_400_000;
            const left = M.left + (start / n) * iw;
            return (
              <g key={name}>
                {m > 0 && <line x1={left} x2={left} y1={M.top} y2={height - M.bottom} stroke={INK.grid} />}
                <text x={left + iw / 24} y={height - 4} textAnchor="middle" fontSize={10} fill={INK.text}>
                  {width < 480 ? name[0] : name.slice(0, 3)}
                </text>
              </g>
            );
          })}
          {([[0, ws, INK.wind], [2, powerKw, INK.power]] as const).map(([panel, values, color]) =>
            area(panel, values).map((a, i) => (
              <g key={`${panel}-${i}`}>
                <path d={a.line + a.close} fill={color} fillOpacity={0.12} />
                <path d={a.line} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" />
              </g>
            ))
          )}
          {wd.map((v, d) => v !== null && <circle key={d} cx={x(d)} cy={y(1, v)} r={width < 480 ? 1.2 : 1.8} fill={INK.direction} />)}
          {day !== null && (
            <g pointerEvents="none">
              <line x1={x(day)} x2={x(day)} y1={M.top} y2={height - M.bottom} stroke={INK.strong} />
              {[ws, wd, powerKw].map((values, i) => {
                const v = values[day];
                return v !== null && <circle key={i} cx={x(day)} cy={y(i, v)} r={4} fill={[INK.wind, INK.direction, INK.power][i]} stroke="#fff" strokeWidth={2} />;
              })}
            </g>
          )}
        </svg>
      </div>
      <Readout>
        {day === null ? (
          "Move over the chart, or tap it, to read a day."
        ) : (
          <>
            <strong className="text-ink-900">{dateText(year, day)}</strong>
            {`: ${say(ws[day], (v) => `${v.toFixed(1)} m/s`)} from ${say(wd[day], bearing)}, ${say(powerKw[day], (v) => `${v.toLocaleString("en", { maximumFractionDigits: v < 10 ? 1 : 0 })} kW`)}`}
          </>
        )}
      </Readout>
    </ChartCard>
  );
}
