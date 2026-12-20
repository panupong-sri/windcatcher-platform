"use client";

import { useWidth } from "@/components/atlas/ui";
import { INK, ticksTo } from "@/components/charts/chartKit";
import { CIRCUIT_COLORS, type CablePlan } from "@/lib/cables";
import type { LayoutPoint } from "@/lib/types";

const H = 260;
const PAD = 24;
const FOOT = 22;

/** The cable route to scale, north up. The link to the grid is drawn as far as the frame. */
export function CablePlanView({ plan }: { plan: CablePlan }) {
  const [ref, width] = useWidth(480);
  const all = [...plan.layout, plan.substation];
  const range = (key: "x" | "y") => [Math.min(...all.map((p) => p[key])), Math.max(...all.map((p) => p[key]))];
  const [[x0, x1], [y0, y1]] = [range("x"), range("y")];
  const k = Math.min((width - 2 * PAD) / Math.max(x1 - x0, 500), (H - FOOT - 2 * PAD) / Math.max(y1 - y0, 500));
  const px = (p: LayoutPoint) => ({ x: width / 2 + (p.x - (x0 + x1) / 2) * k, y: (H - FOOT) / 2 - (p.y - (y0 + y1) / 2) * k });
  const line = (a: LayoutPoint, b: LayoutPoint) => ({ x1: px(a).x, y1: px(a).y, x2: px(b).x, y2: px(b).y });
  const home = px(plan.substation);
  const bar = ticksTo(width / k / 4, 1)[1];
  return (
    <div ref={ref}>
      <svg width={width} height={H} role="img" aria-label={`Plan of ${plan.layout.length} turbines joined by ${plan.circuits.length} cable circuits, north up`} className="block border border-paper-200 bg-paper-50">
        {plan.grid && <line {...line(plan.substation, plan.grid)} stroke={INK.strong} strokeWidth={1.5} strokeDasharray="6 5" />}
        {plan.circuits.map((c, i) =>
          c.spans.map(({ a, b }) => <line key={`${a}-${b}`} {...line(plan.layout[a], b === null ? plan.substation : plan.layout[b])} stroke={CIRCUIT_COLORS[i % CIRCUIT_COLORS.length]} strokeWidth={2} />),
        )}
        {plan.layout.map((p, i) => (
          <circle key={i} cx={px(p).x} cy={px(p).y} r={3.5} fill={INK.power} stroke="#fff" />
        ))}
        <rect x={home.x - 6} y={home.y - 6} width={12} height={12} fill={INK.strong} stroke="#fff" strokeWidth={1.5} />
        <g transform={`translate(12, ${H - 9})`} fontSize={11} fill={INK.text}>
          <path d={`M0.5 -5V0H${bar * k}V-5`} fill="none" stroke={INK.text} />
          <text x={bar * k + 6}>{bar >= 1000 ? `${bar / 1000} km` : `${bar} m`}</text>
        </g>
      </svg>
      <p className="mt-1.5 text-xs text-ink-600">{`Black square: substation.${plan.grid ? " Dashed: link to the grid or shore." : ""} Each colour is one circuit.`}</p>
    </div>
  );
}
