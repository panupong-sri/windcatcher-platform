"use client";

import { DELIVERED, HOME, INK } from "@/lib/atlas/color";
import { rankInsight, ranking } from "@/lib/atlas/mapInsights";
import { countryValue, LARGE, LAYERS, valueAt, position, type Country, type Layer, type View } from "@/lib/atlas/maps";
import { hoverEnd } from "@/lib/pointer";
import { Panel, useWidth } from "../ui";

const ROW = 30;
const AXIS = 24;

/** The best countries and Thailand, from typical land to the windiest 10%. */
export function CountryRank({
  countries,
  layer,
  view,
  financed,
  hovered,
  onHover,
}: {
  countries: Country[];
  layer: Layer;
  view: View;
  financed: boolean;
  hovered: number | null;
  onHover: (country: number | null) => void;
}) {
  const [ref, width] = useWidth();
  const { name, format, range } = LAYERS[layer];
  // Fills the space beside the two panels on wide screens.
  const most = width > 560 ? 20 : 12;
  const label = width < 480 ? 128 : 172;
  const list = ranking(countries, layer, view, financed).map((r, i) => ({ ...r, place: i + 1 }));
  const home = list.find((r) => r.country.iso === "THA");
  const rows = list.slice(0, most);
  if (home && home.place > most) rows.push(home);
  const x = (v: number) => label + position(layer, v, range) * (width - label - 62);
  const height = rows.length * ROW + (home && home.place > most ? 14 : 0) + AXIS;
  const ends = layer !== "season";

  return (
    <Panel
      title={`Best countries and territories: ${name === "LCOE" ? name : name.toLowerCase()}`}
      hint={`Average of each one with at least ${LARGE} map cells${ends ? ". The ring is typical land and the dot the windiest 10% of each cell; the chosen one sets the order" : ""}. Hover or tap to find it on the map.`}
      insight={rankInsight(countries, layer, view, financed)}
    >
      <div ref={ref}>
        <svg width={width} height={height} role="img" aria-label={`Ranking of countries by ${name}. The table below has every value.`} className="block" {...hoverEnd(() => onHover(null))}>
          {[0, 0.25, 0.5, 0.75, 1].map((t) => (
            <g key={t}>
              <line x1={x(valueAt(layer, t, range))} x2={x(valueAt(layer, t, range))} y1={0} y2={height - AXIS} stroke={INK.grid} />
              <text x={x(valueAt(layer, t, range))} y={height - 7} textAnchor="middle" fontSize={10} fill={INK.muted} className="font-mono">
                {format(valueAt(layer, t, range)).replace("/kWh", "")}
              </text>
            </g>
          ))}
          {rows.map(({ country, value, place }, i) => {
            const y = i * ROW + ROW / 2 + (place > most ? 14 : 0);
            const thai = country.iso === "THA";
            const colour = thai ? HOME : DELIVERED;
            const extra = financed ? country.extra : 0;
            const typical = countryValue(country, layer, { ...view, land: "typical" }, extra);
            const top = countryValue(country, layer, { ...view, land: "top" }, extra);
            const right = Math.max(x(typical), x(top));
            return (
              <g key={country.iso} opacity={hovered === null || hovered === country.index ? 1 : 0.4} onPointerEnter={() => onHover(country.index)} onPointerDown={() => onHover(country.index)}>
                {place > most && <line x1={0} x2={width} y1={y - ROW / 2 - 7} y2={y - ROW / 2 - 7} stroke={INK.axis} strokeDasharray="2 4" />}
                <rect y={y - ROW / 2} width={width} height={ROW} fill="transparent" />
                <text x={24} y={y} dy="0.34em" textAnchor="end" fontSize={11} fill={INK.muted} className="font-mono">
                  {place}
                </text>
                <text x={32} y={y} dy="0.34em" fontSize={12} fontWeight={thai ? 600 : 400} fill={thai ? INK.strong : INK.text}>
                  {short(country.name, label)}
                </text>
                {ends && <line x1={x(typical)} x2={x(top)} y1={y} y2={y} stroke={colour} strokeWidth={2} opacity={0.5} />}
                {ends && <circle cx={x(typical)} cy={y} r={4.5} fill={INK.surface} stroke={colour} strokeWidth={2} />}
                <circle cx={x(top)} cy={y} r={5} fill={colour} />
                <text x={right + 11} y={y} dy="0.34em" fontSize={11} fill={INK.strong} className="font-mono">
                  {format(value).replace("/kWh", "").replace(" m/s", "")}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </Panel>
  );
}

const short = (name: string, room: number) => {
  const fit = Math.floor((room - 36) / 6.4);
  return name.length > fit ? `${name.slice(0, fit - 1).trim()}…` : name;
};
