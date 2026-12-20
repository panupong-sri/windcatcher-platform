"use client";

import { DELIVERED, HOME, INK } from "@/lib/atlas/color";
import { costFactor } from "@/lib/atlas/lcoe";
import { scatterInsight } from "@/lib/atlas/mapInsights";
import { countryValue, LARGE, LAYERS, lcoeAt, position, valueAt, type Country, type View } from "@/lib/atlas/maps";
import { hoverEnd } from "@/lib/pointer";
import { Panel, useWidth } from "../ui";

const M = { t: 26, r: 14, b: 40, l: 40 };
/** Named without hovering, most important first. One that would cover another is left out. */
const NAMED = ["THA", "SDN", "DNK", "ARG", "GBR", "EGY", "IND", "DEU", "KEN", "VNM", "PAK", "USA", "CHN", "CHL", "VEN", "BRA", "SOM", "JPN", "IDN", "COD"];
const CF = LAYERS.cf.range;
const CENTS = LAYERS.lcoe.range;
/** Points added to the discount rate by each guide line. */
const LINES = [0, 5, 10];

/** Wind against cost: how far a dot sits above the dashed line is what the country's financing adds. */
export function CountryScatter({ countries, view, hovered, onHover }: {
  countries: Country[];
  view: View;
  hovered: number | null;
  onHover: (country: number | null) => void;
}) {
  const [ref, width] = useWidth();
  // Level with the ranking beside it on wide screens.
  const H = width > 560 ? 590 : 400;
  const iw = width - M.l - M.r;
  const ih = H - M.t - M.b;
  const x = (v: number) => (Math.min(CF[1], v) / CF[1]) * iw;
  const y = (v: number) => (1 - position("lcoe", v, CENTS)) * ih;
  const dots = countries
    .filter((c) => c.cells >= LARGE && c.extra !== undefined)
    .map((c) => ({ c, cf: countryValue(c, "cf", view, 0), cost: countryValue(c, "lcoe", view, c.extra) }));
  const off = dots.filter((d) => d.cost > CENTS[1]).length;
  const line = (extra: number) => {
    const factor = costFactor(view.costs, extra);
    // Only the part inside the chart.
    const points = Array.from({ length: 121 }, (_, i) => 1 + ((CF[1] - 1) * i) / 120).filter((v) => lcoeAt(factor, v) <= CENTS[1] && lcoeAt(factor, v) >= CENTS[0]);
    return { path: points.map((v, i) => `${i ? "L" : "M"}${x(v).toFixed(1)},${y(lcoeAt(factor, v)).toFixed(1)}`).join(""), end: points.at(-1) && { x: x(points.at(-1)!), y: y(lcoeAt(factor, points.at(-1)!)) } };
  };
  const right = (d: (typeof dots)[number]) => x(d.cf) > iw - 120;
  const named: typeof dots = [];
  for (const iso of NAMED) {
    const d = dots.find((e) => e.c.iso === iso);
    if (d && named.every((e) => Math.abs(y(e.cost) - y(d.cost)) > 15 || Math.abs(x(e.cf) - x(d.cf)) > 90)) named.push(d);
  }
  const active = dots.find((d) => d.c.index === hovered);

  return (
    <Panel
      title="Windy but expensive?"
      hint="Each dot is a country or territory, sized by land area. Further right is windier and lower is cheaper. Costs include each country's own financing. Hover or tap to find it on the map."
      insight={scatterInsight(countries, view)}
    >
      <div ref={ref}>
        <svg width={width} height={H} role="img" aria-label="Capacity factor and LCOE by country. The table below has every value." className="block" {...hoverEnd(() => onHover(null))}>
          <g transform={`translate(${M.l},${M.t})`}>
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const v = valueAt("lcoe", t, CENTS);
              return (
                <g key={t} className="pointer-events-none">
                  <line x2={iw} y1={y(v)} y2={y(v)} stroke={INK.grid} />
                  <text x={-8} y={y(v)} dy="0.32em" textAnchor="end" fontSize={11} fill={INK.muted} className="font-mono">
                    {Math.round(v)}¢
                  </text>
                </g>
              );
            })}
            {[0, 20, 40, 60].map((v) => (
              <text key={v} x={x(v)} y={ih + 17} textAnchor={v === 60 ? "end" : "middle"} fontSize={11} fill={INK.muted} className="font-mono">
                {v}%
              </text>
            ))}
            <text x={iw} y={ih + 34} textAnchor="end" fontSize={11} fill={INK.text}>
              Capacity factor →
            </text>
            <text x={-M.l + 4} y={-12} fontSize={11} fill={INK.text}>
              ¢ per kWh
            </text>
            {LINES.map((extra) => {
              const { path, end } = line(extra);
              return (
                <g key={extra} className="pointer-events-none">
                  <path d={path} fill="none" stroke={extra ? INK.axis : INK.muted} strokeWidth={1.5} strokeDasharray={extra ? undefined : "4 4"} />
                  {end && extra > 0 && (
                    <text x={end.x} y={end.y - 6} textAnchor="end" fontSize={10} fill={INK.muted} stroke={INK.surface} strokeWidth={3} paintOrder="stroke">
                      +{extra} points
                    </text>
                  )}
                </g>
              );
            })}
            {[...dots]
              .sort((a, b) => Number(a.c.iso === "THA") - Number(b.c.iso === "THA") || b.c.area - a.c.area)
              .map(({ c, cf, cost }) => (
                <circle
                  key={c.iso}
                  r={Math.min(20, 3.5 + Math.sqrt(c.area) * 0.45)}
                  fill={c.iso === "THA" ? HOME : DELIVERED}
                  fillOpacity={hovered === null || hovered === c.index ? (c.iso === "THA" ? 1 : 0.6) : 0.14}
                  stroke={hovered === c.index ? "#fff" : INK.surface}
                  strokeWidth={1.5}
                  style={{ transform: `translate(${x(cf)}px, ${y(cost)}px)`, transition: "transform 400ms ease-out" }}
                  onPointerEnter={() => onHover(c.index)}
                  onPointerDown={() => onHover(c.index)}
                />
              ))}
            {(active ? [active] : named).map((d) => (
              <text
                key={d.c.iso}
                textAnchor={right(d) ? "end" : "start"}
                dy="-0.8em"
                fontSize={active ? 12 : 11}
                fontWeight={active || d.c.iso === "THA" ? 600 : 400}
                fill={active ? "#fff" : INK.text}
                stroke={INK.surface}
                strokeWidth={3}
                paintOrder="stroke"
                className="pointer-events-none"
                style={{ transform: `translate(${x(d.cf) + (right(d) ? -4 : 4)}px, ${y(d.cost)}px)`, transition: "transform 400ms ease-out" }}
              >
                {d.c.name}
                {active && ` ${LAYERS.cf.format(d.cf)}, ${LAYERS.lcoe.format(d.cost)}`}
              </text>
            ))}
          </g>
        </svg>
      </div>
      <p className="mt-1 text-xs leading-relaxed text-haze-400">
        Dashed line: LCOE with the same financing everywhere. The other lines add 5 and 10 points to the discount rate. Build cost is the same for every
        country here, though in reality it differs. Places without a financing estimate are left out. Thailand is amber.
        {off > 0 && ` ${off} ${off === 1 ? "country costs" : "countries cost"} more than ${CENTS[1]}¢ and ${off === 1 ? "sits" : "sit"} at the top edge.`}
      </p>
    </Panel>
  );
}
