"use client";

import { useMemo } from "react";
import { bearing } from "@/components/atlas/ui";
import { makeColorFn } from "@/lib/colorRamp";
import { clockInsight, dateText, MONTHS } from "@/lib/siteInsight";
import type { WindYear } from "@/lib/types";
import { daysIn, firstDay, smoothDays, type Picked } from "@/lib/yearPick";
import { ChartCard, Choices, HAND, INK, SPEED_RAMP, ticksTo } from "./chartKit";

const S = 440;
const C = S / 2;
const HOLE = 60;
const RIM = C - 26;
const color = makeColorFn(SPEED_RAMP);

const line = (points: [number, number][]) => `M${points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join("L")}Z`;

/** The year as a clock face: one spoke per day, longer and darker for more wind. */
export function WindClock({ wind, years, picked }: { wind: WindYear; years: number[]; picked: Picked }) {
  const { index, year, day, month, setDay, setMonth, setYear } = picked;
  const { ws, wd } = wind.daily[index];
  const n = daysIn(year);
  // One scale for all years, so switching shows the real difference.
  const { top, ticks } = useMemo(() => {
    const top = Math.max(1, Math.ceil(Math.max(...wind.daily.flatMap((y) => y.ws.map((v) => v ?? 0)))));
    return { top, ticks: ticksTo(top, 3).filter((v) => v > 0 && v <= top) };
  }, [wind]);

  const { spokes, ring } = useMemo(() => {
    const at = (d: number, v: number): [number, number] => {
      const a = ((d + 0.5) / n) * 2 * Math.PI;
      const r = HOLE + (v / top) * (RIM - HOLE);
      return [C + Math.sin(a) * r, C - Math.cos(a) * r];
    };
    return {
      spokes: ws.map((v, d) => {
        if (v === null) return null;
        const [a, b] = [at(d, 0), at(d, v)];
        return <line key={d} x1={a[0].toFixed(1)} y1={a[1].toFixed(1)} x2={b[0].toFixed(1)} y2={b[1].toFixed(1)} stroke={`rgb(${color((v / top - 0.15) / 0.7).join(",")})`} strokeWidth={2.1} />;
      }),
      ring: line(smoothDays(ws, 21).map((v, d) => at(d, v))),
    };
  }, [ws, n, top]);

  const spot = (d: number, r: number): [number, number] => {
    const a = (d / n) * 2 * Math.PI;
    return [C + Math.sin(a) * r, C - Math.cos(a) * r];
  };
  const [from, to] = [firstDay(year, month), month === 11 ? n : firstDay(year, month + 1)];
  const [a, b, c, e] = [spot(from, HOLE), spot(from, RIM), spot(to, RIM), spot(to, HOLE)];
  const wedge = `M${a}L${b}A${RIM},${RIM} 0 0 1 ${c}L${e}A${HOLE},${HOLE} 0 0 0 ${a}Z`;
  const base = spot(day + 0.5, HOLE);
  const hand = spot(day + 0.5, RIM);

  function turn(ev: React.PointerEvent<SVGSVGElement>) {
    if (ev.type === "pointermove" && ev.buttons === 0) return;
    const box = ev.currentTarget.getBoundingClientRect();
    const angle = Math.atan2(ev.clientX - box.left - box.width / 2, box.height / 2 - (ev.clientY - box.top));
    setDay(Math.floor((angle / (2 * Math.PI)) * n));
  }
  const key = (ev: React.KeyboardEvent) => {
    const go = { ArrowLeft: () => setDay(day - 1), ArrowRight: () => setDay(day + 1), PageUp: () => setMonth(month - 1), PageDown: () => setMonth(month + 1) }[ev.key];
    if (!go) return;
    ev.preventDefault();
    go();
  };
  const date = dateText(year, day);
  const speed = ws[day];
  const from16 = wd[day];

  return (
    <ChartCard
      title="Wind speed: the year as a clock"
      hint="One spoke per day at hub height, January at the top, running clockwise. Drag the hand to choose a month."
      action={<Choices label="Year" options={years.map((y) => `${y}`)} value={index} onChange={setYear} />}
    >
      <svg
        viewBox={`0 0 ${S} ${S}`}
        className="mx-auto block h-auto w-full max-w-[32rem] cursor-pointer touch-pan-y select-none"
        onPointerDown={turn}
        onPointerMove={turn}
        onKeyDown={key}
        tabIndex={0}
        role="slider"
        aria-label="Day of the year. Arrow keys move a day, Page Up and Page Down a month."
        aria-valuemin={1}
        aria-valuemax={n}
        aria-valuenow={day + 1}
        aria-valuetext={`${date}: ${speed === null ? "no data" : `${speed.toFixed(1)} m/s`}`}
      >
        <rect width={S} height={S} fill="transparent" />
        <path d={wedge} fill="#fdf0dc" />
        <circle cx={C} cy={C} r={RIM} fill="none" stroke={INK.axis} />
        {ticks.map((v) => (
          <circle key={v} cx={C} cy={C} r={HOLE + (v / top) * (RIM - HOLE)} fill="none" stroke={INK.grid} />
        ))}
        {spokes}
        <path d={ring} fill="none" stroke="#fff" strokeWidth={4.5} strokeLinejoin="round" />
        <path d={ring} fill="none" stroke={INK.strong} strokeWidth={1.8} strokeLinejoin="round" />
        {/* Ring speeds sit on the line between two months that the hand rarely covers. */}
        {ticks.map((v) => {
          const r = HOLE + (v / top) * (RIM - HOLE);
          return (
            <text key={v} x={C} y={C - r} dy="0.32em" textAnchor="middle" fontSize={10} className="max-sm:text-[13px]" fill={INK.text} stroke="#fff" strokeWidth={4} paintOrder="stroke">
              {v === ticks[ticks.length - 1] ? `${v} m/s` : v}
            </text>
          );
        })}
        <line x1={base[0]} y1={base[1]} x2={hand[0]} y2={hand[1]} stroke={HAND} strokeWidth={2.5} />
        <circle cx={hand[0]} cy={hand[1]} r={7} fill={HAND} stroke="#fff" strokeWidth={2} />
        {MONTHS.map((name, m) => {
          const [x, y] = spot(firstDay(year, m) + 15, RIM + 15);
          return (
            <text key={name} x={x} y={y} dy="0.32em" textAnchor="middle" fontSize={11} className="max-sm:text-[14px]" fontWeight={m === month ? 700 : 400} fill={m === month ? INK.strong : INK.text}>
              {name.slice(0, 3)}
            </text>
          );
        })}
        <text x={C} y={C - 18} textAnchor="middle" fontSize={12} fill={INK.text}>
          {date}
        </text>
        <text x={C} y={C + 8} textAnchor="middle" fontSize={24} fontWeight={600} fill={INK.strong}>
          {speed === null ? "–" : speed.toFixed(1)}
        </text>
        <text x={C} y={C + 25} textAnchor="middle" fontSize={11} className="max-sm:text-[13px]" fill={INK.text}>
          {speed === null || from16 === null ? "no data" : `m/s from ${bearing(from16).split(" ")[1]}`}
        </text>
      </svg>
      <p className="mt-2 flex items-center gap-2 text-xs text-ink-600">
        <span aria-hidden className="inline-block h-0.5 w-5 bg-ink-900" />
        Three-week average
      </p>
      <p className="mt-2 text-sm text-ink-700">{clockInsight(wind, years)}</p>
    </ChartCard>
  );
}
