"use client";

import { useMemo } from "react";
import { css, glow, HOME, INK } from "@/lib/atlas/color";
import { useLabStore } from "@/lib/atlas/store";
import { clockInsight, dayLabel, DAYS, MONTH_START, smooth } from "@/lib/atlas/windYear";
import { path } from "@/components/wiki/figures/kit";
import { MONTHS } from "../maps/LatitudeCharts";
import { Choice, Legend, Panel } from "../ui";

const S = 440;
const C = S / 2;
const HOLE = 58;
const RIM = C - 24;

const point = (day: number, r: number): [number, number] => {
  const a = (day / DAYS) * 2 * Math.PI;
  return [C + Math.sin(a) * r, C - Math.cos(a) * r];
};
/** The rim is always full power, so places and turbines can be compared. */
const radius = (v: number) => HOLE + (v / 100) * (RIM - HOLE);

/** The year as a clock face: one spoke per day, longer and brighter for more. */
export function YearClock({ days, source, years }: { days: number[]; source: string; years: number[] }) {
  const { day, calendar, setDay, setCalendar } = useLabStore();
  const year = years[calendar];
  const insight = useMemo(() => clockInsight(days, year), [days, year]);
  const ring = useMemo(() => `${path(smooth(days, 21).map((v, d) => point(d + 0.5, radius(v))))}Z`, [days]);
  const spokes = useMemo(
    () =>
      days.map((v, d) => {
        const [a, b] = [point(d + 0.5, HOLE), point(d + 0.5, radius(v))];
        return <line key={d} x1={a[0].toFixed(1)} y1={a[1].toFixed(1)} x2={b[0].toFixed(1)} y2={b[1].toFixed(1)} stroke={css(glow(0.3 + 0.6 * (v / 100)))} strokeWidth={2.2} />;
      }),
    [days],
  );

  function turn(e: React.PointerEvent<SVGSVGElement>) {
    if (e.type === "pointermove" && e.buttons === 0) return;
    const b = e.currentTarget.getBoundingClientRect();
    const angle = Math.atan2(e.clientX - b.left - b.width / 2, b.height / 2 - (e.clientY - b.top));
    setDay(Math.floor((((angle / (2 * Math.PI)) * DAYS) % DAYS) + DAYS) % DAYS);
  }
  const base = point(day + 0.5, HOLE);
  const hand = point(day + 0.5, RIM - 2);

  return (
    <Panel
      title="The year as a clock"
      hint={`One spoke per day, January at the top and running clockwise. The outer ring is full power all day. ${source} Drag around it to pick a day.`}
      insight={insight}
      actions={<Choice label="Year" value={String(calendar)} options={years.map((y, i) => ({ value: String(i), label: String(y) }))} onChange={(v) => setCalendar(Number(v))} />}
    >
      <div className="mx-auto w-full max-w-[460px]">
        <svg
          viewBox={`0 0 ${S} ${S}`}
          className="block h-auto w-full cursor-pointer touch-pan-y select-none"
          onPointerDown={turn}
          onPointerMove={turn}
          role="img"
          aria-label={`Daily output round ${year}. ${dayLabel(day)}: ${days[day].toFixed(0)}% of full power`}
        >
          {[50, 100].map((v) => (
            <circle key={v} cx={C} cy={C} r={radius(v)} fill="none" stroke={INK.axis} />
          ))}
          {spokes}
          <path d={ring} fill="none" stroke={INK.surface} strokeWidth={5} />
          <path d={ring} fill="none" stroke="#fff" strokeWidth={2} />
          <line x1={base[0]} y1={base[1]} x2={hand[0]} y2={hand[1]} stroke={HOME} strokeWidth={3} />
          <circle cx={hand[0]} cy={hand[1]} r={6} fill={HOME} stroke="#fff" strokeWidth={2} />
          {MONTHS.map((m, i) => {
            const [x, y] = point(MONTH_START[i] + 15, RIM + 14);
            return (
              <text key={m} x={x} y={y} dy="0.32em" textAnchor="middle" fontSize={11} className="max-sm:text-[14px]" fill={INK.text}>
                {m}
              </text>
            );
          })}
          <text x={C} y={C - 14} textAnchor="middle" fontSize={13} fill={INK.text}>
            {dayLabel(day)}
          </text>
          <text x={C} y={C + 10} textAnchor="middle" fontSize={22} fontWeight={600} fill="#fff">
            {days[day].toFixed(0)}%
          </text>
          <text x={C} y={C + 27} textAnchor="middle" fontSize={11} className="max-sm:text-[13px]" fill={INK.muted}>
            of full power
          </text>
        </svg>
      </div>
      <div className="mt-3">
        <Legend items={[{ id: "ring", name: "Three-week average", color: "#fff" }]} />
      </div>
    </Panel>
  );
}
