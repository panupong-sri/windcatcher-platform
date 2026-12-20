"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { css, DELIVERED, glow, GLOW_GRADIENT, HOME, INK } from "@/lib/atlas/color";
import { dailyInsight, DAWN, DUSK, hourName, type Daily, type DailyPlace } from "@/lib/atlas/daily";
import { loadDaily, useNearby } from "@/lib/atlas/useWorld";
import { hoverEnd } from "@/lib/pointer";
import { path } from "@/components/wiki/figures/kit";
import { Choice, Legend, Panel, ScaleKey, useWidth } from "../ui";
import { MONTHS } from "./LatitudeCharts";

const TOP = 200;
const TICKS = [0, 6, 12, 18];

export function DayNight() {
  const [ref, data, failed] = useNearby(loadDaily);
  return (
    <div ref={ref} className="mt-4">
      {data ? (
        <Places data={data} />
      ) : (
        <Panel title="Day or night?">
          <p role={failed ? "alert" : undefined} className="py-32 text-center text-sm text-haze-400">
            {failed ? "The day and night data didn't load. Check your connection and reload the page." : "Loading…"}
          </p>
        </Panel>
      )}
    </div>
  );
}

function Places({ data }: { data: Daily }) {
  const [id, setId] = useState(data.places[0].id);
  const place = data.places.find((p) => p.id === id)!;
  const insight = useMemo(() => dailyInsight(place), [place]);
  return (
    <Panel
      title="Day or night?"
      hint="The daily rhythm depends on the place and has little to do with latitude. After sunset the ground cools and stops slowing the air above it, so wind at turbine height often picks up at night. Hours follow the sun, which is highest around 12:00."
      insight={insight}
    >
      <div>
        <Choice label="Place" value={id} options={data.places.map((p) => ({ value: p.id, label: p.name.split(",")[0] }))} onChange={setId} />
      </div>
      <div className="mt-5 grid grid-cols-1 gap-x-10 gap-y-8 lg:grid-cols-2">
        <Calendar place={place} />
        <Heights place={place} />
      </div>
      <p className="mt-4 text-xs text-haze-400">
        ERA5 weather data, {data.years[0]} to {data.years[1]}. Sudden steps from one hour to the next, at the same two times every day, come
        from how ERA5 is put together, not from the wind.
      </p>
    </Panel>
  );
}

function Calendar({ place }: { place: DailyPlace }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [at, setAt] = useState<{ month: number; hour: number } | null>(null);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    place.energy.forEach((month, m) =>
      month.forEach((v, h) => {
        ctx.fillStyle = css(glow(0.08 + 0.92 * (v / TOP)));
        ctx.fillRect(h, m, 1, 1);
      }),
    );
  }, [place]);

  function point(e: React.PointerEvent) {
    const r = e.currentTarget.getBoundingClientRect();
    const step = (share: number, n: number) => Math.min(n - 1, Math.max(0, Math.floor(share * n)));
    setAt({ hour: step((e.clientX - r.left) / r.width, 24), month: step((e.clientY - r.top) / r.height, 12) });
  }

  return (
    <div className="min-w-0">
      <h4 className="mb-2 text-xs text-haze-300">Energy of a V80 at 100 m, against the place&apos;s own average</h4>
      <div className="pl-9">
        <div className="relative h-64 cursor-crosshair" onPointerMove={point} {...hoverEnd(() => setAt(null))} onPointerDown={point}>
          <canvas
            ref={canvas}
            width={24}
            height={12}
            className="block h-full w-full"
            style={{ imageRendering: "pixelated" }}
            role="img"
            aria-label={`Energy by month and hour of the day in ${place.name}`}
          />
          {[DAWN, DUSK].map((h) => (
            <div key={h} aria-hidden className="pointer-events-none absolute inset-y-0 border-l border-haze-100/40" style={{ left: `${(h / 24) * 100}%` }} />
          ))}
          <div aria-hidden className="pointer-events-none absolute inset-y-0 right-full mr-2 grid grid-rows-12 items-center font-mono text-[11px] text-haze-400">
            {MONTHS.map((m) => (
              <span key={m}>{m}</span>
            ))}
          </div>
        </div>
        <div aria-hidden className="relative mt-1.5 h-4 font-mono text-[11px] text-haze-400">
          {TICKS.map((h) => (
            <span key={h} className="absolute" style={{ left: `${(h / 24) * 100}%` }}>
              {hourName(h)}
            </span>
          ))}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <ScaleKey gradient={GLOW_GRADIENT} from="0%" to={`${TOP}% or more`} />
        <span className="min-h-4 font-mono text-xs text-haze-300">
          {at && `${MONTHS[at.month]}, ${hourName(at.hour)}: ${place.energy[at.month][at.hour]}% of average`}
        </span>
      </div>
    </div>
  );
}

const H = 280;
const M = { top: 8, right: 2, bottom: 22, left: 26 };
const FAST = 10;

function Heights({ place }: { place: DailyPlace }) {
  const [ref, width] = useWidth();
  const [at, setAt] = useState<number | null>(null);
  const x = (h: number) => M.left + (h / 24) * (width - M.left - M.right);
  const y = (v: number) => H - M.bottom - (v / FAST) * (H - M.top - M.bottom);
  // Each value sits in the middle of its hour, as in the calendar.
  const line = (v: number[]) => path(v.map((s, h) => [x(h + 0.5), y(s)]));
  const lines = [
    { id: "100", name: "100 m, turbine height", color: DELIVERED, values: place.ws100 },
    { id: "10", name: "10 m, near the ground", color: HOME, values: place.ws10 },
  ];
  return (
    <div className="min-w-0">
      <h4 className="mb-2 text-xs text-haze-300">Average wind by hour, m/s. Night is shaded.</h4>
      <div ref={ref}>
        <svg
          width={width}
          height={H}
          role="img"
          aria-label={`Average wind by hour at 10 m and 100 m in ${place.name}`}
          className="block"
          onPointerMove={(e) => {
            const left = e.currentTarget.getBoundingClientRect().left;
            setAt(Math.min(23, Math.max(0, Math.floor(((e.clientX - left - M.left) / (width - M.left - M.right)) * 24))));
          }}
          {...hoverEnd(() => setAt(null))}
        >
          {[[0, DAWN], [DUSK, 24]].map(([from, to]) => (
            <rect key={from} x={x(from)} y={y(FAST)} width={x(to) - x(from)} height={y(0) - y(FAST)} fill={INK.grid} opacity={0.45} />
          ))}
          {[0, 2, 4, 6, 8, 10].map((v) => (
            <g key={v}>
              <line x1={M.left} x2={width - M.right} y1={y(v)} y2={y(v)} stroke={v ? INK.grid : INK.axis} />
              <text x={M.left - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill={INK.muted}>
                {v}
              </text>
            </g>
          ))}
          {TICKS.map((h) => (
            <text key={h} x={x(h)} y={H - 5} fontSize="11" fill={INK.muted} className="font-mono">
              {hourName(h)}
            </text>
          ))}
          {at !== null && <line x1={x(at + 0.5)} x2={x(at + 0.5)} y1={y(FAST)} y2={y(0)} stroke={INK.muted} />}
          {lines.map((l) => (
            <g key={l.id}>
              <path d={line(l.values)} fill="none" stroke={l.color} strokeWidth="2.5" />
              {at !== null && <circle cx={x(at + 0.5)} cy={y(l.values[at])} r="4.5" fill={l.color} stroke={INK.surface} strokeWidth="2" />}
            </g>
          ))}
        </svg>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <Legend items={lines.map((l) => ({ id: l.id, name: l.name, color: l.color, note: at === null ? undefined : l.values[at].toFixed(1) }))} />
        <span className="min-h-4 font-mono text-xs text-haze-300">{at !== null && hourName(at)}</span>
      </div>
    </div>
  );
}
