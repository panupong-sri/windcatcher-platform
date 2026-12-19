"use client";

import { DELIVERED, INK } from "@/lib/atlas/color";
import { LAYOUTS, type Layout } from "@/lib/atlas/layout";
import { pct, type Range } from "@/lib/atlas/layoutInsights";
import { cn } from "@/lib/utils";
import { useWidth } from "../ui";
import { lossAxis } from "./TurnCurve";

const ROW = 40;
const LEFT = 92;
const RIGHT = 14;

const nameOf = (id: Layout) => LAYOUTS.find((l) => l.id === id)!.name;

export function RankChart({
  title, here, even, layout, turn, onLayout,
}: {
  title: string;
  here: Range[];
  even: Range[] | null;
  layout: Layout;
  turn: number;
  onLayout: (l: Layout) => void;
}) {
  const [ref, width] = useWidth();
  const order = [...here].sort((a, b) => a.best - b.best).map((r) => r.layout);
  const ticks = lossAxis(Math.max(...here.map((r) => r.worst), ...(even ?? []).map((r) => r.worst)));
  const top = ticks[ticks.length - 1];
  const x = (v: number) => LEFT + (v / top) * (width - LEFT - RIGHT);

  const group = (name: string, rows: Range[]) => {
    const height = order.length * ROW + 24;
    return (
      <div>
        <p className="text-xs text-haze-300">{name}</p>
        <svg width={width} height={height} className="block" role="group" aria-label={`Wake loss by layout, ${name}`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1={4} y2={height - 20} stroke={t ? INK.grid : INK.axis} />
              <text x={x(t)} y={height - 6} textAnchor="middle" fontSize="11" fill={INK.muted}>
                {t}%
              </text>
            </g>
          ))}
          {order.map((id, i) => {
            const r = rows.find((q) => q.layout === id)!;
            const y = i * ROW + ROW / 2 + 2;
            const on = id === layout;
            const wide = x(r.worst) - x(r.best) > 10;
            return (
              <g key={id} className="cursor-pointer" onClick={() => onLayout(id)}>
                <title>{`${nameOf(id)}: ${pct(r.best)} to ${pct(r.worst)}, ${pct(r.now)} turned ${turn}°`}</title>
                <rect x={0} y={y - ROW / 2} width={width} height={ROW} fill="transparent" />
                <text x={0} y={y + 4} fontSize="12" fill={on ? INK.strong : INK.text} fontWeight={on ? 600 : 400}>
                  {nameOf(id)}
                </text>
                {wide && <rect x={x(r.best)} y={y - 4} width={x(r.worst) - x(r.best)} height={8} rx={4} fill={on ? DELIVERED : INK.axis} />}
                <circle cx={x(r.now)} cy={y} r="5.5" fill={on ? INK.strong : INK.text} stroke={INK.surface} strokeWidth="2" />
              </g>
            );
          })}
        </svg>
      </div>
    );
  };

  return (
    <div ref={ref} className="space-y-4">
      {group(title, here)}
      {even && group("Same farm in even wind", even)}
      <p className="text-xs text-haze-400">The dot is the loss at the current angle, {turn}°.</p>
      <details className="text-xs text-haze-300">
        <summary className="cursor-pointer py-1 hover:text-haze-100">Show the numbers</summary>
        <div className="overflow-x-auto">
          <table className="mt-2 w-full text-right font-mono">
            <thead className="font-sans text-haze-400">
              <tr>
                <th className="py-1 text-left font-normal">Layout</th>
                {["Best", "Worst", `At ${turn}°`].map((h) => (
                  <th key={h} className="py-1 pl-3 font-normal">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {order.map((id) => {
                const r = here.find((q) => q.layout === id)!;
                return (
                  <tr key={id} className={cn("border-t border-night-700", id === layout && "text-haze-100")}>
                    <td className="py-1 text-left font-sans">{nameOf(id)}</td>
                    <td className="pl-3">{pct(r.best)}</td>
                    <td className="pl-3">{pct(r.worst)}</td>
                    <td className="pl-3">{pct(r.now)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
