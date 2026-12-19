"use client";

import { useState } from "react";
import { DELIVERED, INK } from "@/lib/atlas/color";
import { countryValue, LAYERS, position, valueAt, type Country, type Layer, type View } from "@/lib/atlas/maps";
import { THAI_RANGE, type Province } from "@/lib/atlas/thailand";
import { hoverEnd } from "@/lib/pointer";
import { Choice, Panel, useWidth } from "../ui";

const ROW = 30;
const AXIS = 24;
const SHOWN = 12;

/** Provinces by the map's layer, or by how much windy land they have. */
export function ProvinceRank({ provinces, means, layer, view, extra, hovered, onHover }: {
  provinces: Province[];
  means: Country[];
  layer: Layer;
  view: View;
  extra: number;
  hovered: number | null;
  onHover: (province: number | null) => void;
}) {
  const [by, setBy] = useState<"layer" | "area">("area");
  const [ref, width] = useWidth();
  const range = THAI_RANGE[layer];
  const { name, format, better } = LAYERS[layer];
  const label = width < 480 ? 128 : 184;
  const value = (i: number) => (by === "area" ? provinces[i].windy["6"] : countryValue(means[i], layer, view, extra));
  const order = provinces.map((_, i) => i).sort((a, b) => (by === "layer" && better === "low" ? value(a) - value(b) : value(b) - value(a)));
  const rows = order.slice(0, SHOWN);
  const widest = Math.max(...rows.map((i) => provinces[i].windy["6"]));
  const room = width - label - 66;
  const x = (v: number) => label + (by === "area" ? v / widest : position(layer, v, range)) * room;
  const height = rows.length * ROW + (by === "area" ? 0 : AXIS);
  const ends = by === "layer" && layer !== "season";
  const none = provinces.filter((p) => p.windy["6"] < 1).length;
  const total = provinces.reduce((s, p) => s + p.windy["6"], 0);
  const half = order.reduce((s, i) => (s.sum < total / 2 ? { sum: s.sum + provinces[i].windy["6"], n: s.n + 1 } : s), { sum: 0, n: 0 }).n;
  const [first, last] = [order[0], order[order.length - 1]];
  const insight =
    by === "area"
      ? `Half of Thailand's windy land is in ${half} of 77 provinces, and ${none} provinces have less than 1 km² of it.`
      : `${provinces[first].name} comes first with ${format(value(first))}. ${provinces[last].name} is last with ${format(value(last))}.`;

  return (
    <Panel
      title={by === "area" ? "Provinces with the most windy land" : `Best provinces: ${name === "LCOE" ? name : name.toLowerCase()}`}
      hint={by === "area" ? "Area that averages 6 m/s or more at 100 m. Hover or tap to find the province on the map." : `Average of each province.${ends ? " The ring is typical land and the dot its windiest 10%; the chosen one sets the order." : ""} Hover or tap to find it on the map.`}
      insight={insight}
      actions={
        <Choice
          label="Rank provinces by"
          value={by}
          onChange={setBy}
          options={[
            { value: "area", label: "Windy land" },
            { value: "layer", label: name },
          ]}
        />
      }
    >
      <div ref={ref}>
        <svg width={width} height={height} role="img" aria-label="Ranking of provinces. The table below has every value." className="block" {...hoverEnd(() => onHover(null))}>
          {by === "layer" &&
            [0, 0.25, 0.5, 0.75, 1].map((t) => (
              <g key={t}>
                <line x1={x(valueAt(layer, t, range))} x2={x(valueAt(layer, t, range))} y1={0} y2={height - AXIS} stroke={INK.grid} />
                <text x={x(valueAt(layer, t, range))} y={height - 7} textAnchor="middle" fontSize={10} fill={INK.muted} className="font-mono">
                  {format(valueAt(layer, t, range)).replace("/kWh", "")}
                </text>
              </g>
            ))}
          {rows.map((i, at) => {
            const y = at * ROW + ROW / 2;
            const typical = x(countryValue(means[i], layer, { ...view, land: "typical" }, extra));
            const top = x(countryValue(means[i], layer, { ...view, land: "top" }, extra));
            const right = by === "area" ? x(value(i)) : ends ? Math.max(typical, top) : x(value(i));
            return (
              <g key={i} opacity={hovered === null || hovered === i ? 1 : 0.4} onPointerEnter={() => onHover(i)} onPointerDown={() => onHover(i)}>
                <rect y={y - ROW / 2} width={width} height={ROW} fill="transparent" />
                <text x={20} y={y} dy="0.34em" textAnchor="end" fontSize={11} fill={INK.muted} className="font-mono">
                  {at + 1}
                </text>
                <text x={28} y={y} dy="0.34em" fontSize={12} fill={INK.text}>
                  {provinces[i].name.length > (label - 32) / 6.4 ? `${provinces[i].name.slice(0, Math.floor((label - 32) / 6.4) - 1).trim()}…` : provinces[i].name}
                </text>
                {by === "area" ? (
                  <path d={`M${label},${y - 7}H${right - 4}q4,0 4,4v6q0,4 -4,4H${label}Z`} fill={DELIVERED} />
                ) : (
                  <>
                    {ends && <line x1={typical} x2={top} y1={y} y2={y} stroke={DELIVERED} strokeWidth={2} opacity={0.5} />}
                    {ends && <circle cx={typical} cy={y} r={4.5} fill={INK.surface} stroke={DELIVERED} strokeWidth={2} />}
                    <circle cx={ends ? top : right} cy={y} r={5} fill={DELIVERED} />
                  </>
                )}
                <text x={right + 10} y={y} dy="0.34em" fontSize={11} fill={INK.strong} className="font-mono">
                  {by === "area" ? `${Math.round(value(i))} km²` : format(value(i)).replace("/kWh", "").replace(" m/s", "")}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </Panel>
  );
}
