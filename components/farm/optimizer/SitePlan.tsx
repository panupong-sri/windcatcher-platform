"use client";

import { useWidth } from "@/components/atlas/ui";
import { INK, ticksTo } from "@/components/charts/chartKit";
import { distanceText, farmDimensions, turn, type Dimension } from "@/lib/distances";
import type { LayoutOption, LayoutPoint } from "@/lib/types";

const H = 380;
/** Room around the turbines for the dimension lines, and around the site outline, px. */
const ROOM = 72;
const EDGE = 14;
const FOOT = 26;
/** How far the dimension lines stand off the farm, px. */
const NEAR = 24;
const FAR = 50;

type Px = { x: number; y: number };

/** A layout to scale with its distances, and the site outline when there is one. North is up. */
export function SitePlan({ option, diameterM, boundary }: { option: LayoutOption; diameterM: number; boundary: LayoutPoint[] | null }) {
  const [ref, width] = useWidth(480);
  const { layout, turnDeg } = option;

  // The largest scale that leaves room on every side.
  const fit = (key: "x" | "y", size: number) => {
    const groups = [{ v: layout.map((p) => p[key]), room: ROOM }, ...(boundary ? [{ v: boundary.map((p) => p[key]), room: EDGE }] : [])];
    const ends = groups.map((g) => ({ low: Math.min(...g.v), high: Math.max(...g.v), room: g.room }));
    const scale = Math.min(...ends.flatMap((a) => ends.map((b) => (size - a.room - b.room) / Math.max(a.high - b.low, 1))));
    return { scale, ends };
  };
  const [fx, fy] = [fit("x", width), fit("y", H - FOOT)];
  const k = Math.min(fx.scale, fy.scale, 60 / diameterM);
  const middle = (f: typeof fx) => (Math.min(...f.ends.map((e) => e.low * k - e.room)) + Math.max(...f.ends.map((e) => e.high * k + e.room))) / 2;
  const [mx, my] = [middle(fx), middle(fy)];
  const px = (p: LayoutPoint): Px => ({ x: p.x * k - mx + width / 2, y: -(p.y * k - my) + (H - FOOT) / 2 });

  const dims = farmDimensions(option, diameterM);
  const low = { x: dims.row.all.from.x, y: dims.across ? dims.across.all.from.y : dims.row.all.from.y };
  // Straight distances from the farm's lower side (for rows) or left side (across).
  const line = (d: Dimension, along: "x" | "y", off: number, extra = "") => {
    const across = along === "x" ? "y" : "x";
    const on = (p: LayoutPoint): LayoutPoint => ({ ...p, [across]: low[across] - off / k });
    const past = (p: LayoutPoint): LayoutPoint => ({ ...p, [across]: low[across] - (off + 5) / k });
    const at = (p: LayoutPoint) => px(turn(p, turnDeg));
    return <DimensionLine key={along + off} from={at(on(d.from))} to={at(on(d.to))} feet={[[at(d.from), at(past(d.from))], [at(d.to), at(past(d.to))]]} away={at({ x: 0, y: 0, [across]: -1 / k })} origin={at({ x: 0, y: 0 })} text={distanceText(d.metres, diameterM) + extra} />;
  };
  const same = (a: Dimension | null, b: Dimension) => a !== null && Math.abs(a.metres - b.metres) < 2;
  const lines = layout.length < 2 ? [] : [
    dims.row.step && line(dims.row.step, "x", NEAR),
    !same(dims.row.step, dims.row.all) && dims.row.all.metres > 1 && line(dims.row.all, "x", FAR, " in all"),
    dims.across?.step && line(dims.across.step, "y", NEAR),
    dims.across && !same(dims.across.step, dims.across.all) && line(dims.across.all, "y", FAR, " in all"),
  ];

  const bar = ticksTo(width / k / 4, 1)[1];
  const dot = Math.max((diameterM / 2) * k, 3.5);
  return (
    <div ref={ref}>
      <svg width={width} height={H} role="img" aria-label={`Plan of ${layout.length} turbines with distances, north up`} className="block border border-paper-200 bg-paper-50">
        {boundary && <polygon points={boundary.map((p) => `${px(p).x},${px(p).y}`).join(" ")} fill={INK.wind} fillOpacity={0.08} stroke={INK.wind} strokeWidth={1.5} />}
        {lines}
        {layout.map((p, i) => (
          <circle key={i} cx={px(p).x} cy={px(p).y} r={dot} fill={INK.power} />
        ))}
        <g transform={`translate(12, ${H - 10})`} fontSize={11} fill={INK.text}>
          <path d={`M0.5 -5V0H${bar * k}V-5`} fill="none" stroke={INK.text} />
          <text x={bar * k + 6} y={0}>{bar >= 1000 ? `${bar / 1000} km` : `${bar} m`}</text>
        </g>
        <g transform={`translate(${width - 16}, 14)`} fontSize={10} fill={INK.text} textAnchor="middle">
          <path d="M0 -8L4 4L0 1L-4 4Z" />
          <text y={15}>N</text>
        </g>
      </svg>
      <p className="mt-1.5 text-xs text-ink-600">
        {`Measured between turbine centres, in metres and rotor diameters (D = ${Number(diameterM.toFixed(1))} m).${option.pattern === "staggered" ? " The distance between rows is measured square to the rows, not from turbine to turbine." : ""}`}
      </p>
    </div>
  );
}

function DimensionLine({ from, to, feet, away, origin, text }: { from: Px; to: Px; feet: [Px, Px][]; /** A step off the farm, as seen from `origin`. */ away: Px; origin: Px; text: string }) {
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const [ux, uy] = [(to.x - from.x) / length, (to.y - from.y) / length];
  const size = Math.hypot(away.x - origin.x, away.y - origin.y) || 1;
  const off = { x: ((away.x - origin.x) / size) * 11, y: ((away.y - origin.y) / size) * 11 };
  const angle = (Math.atan2(uy, ux) * 180) / Math.PI;
  const upright = angle > 90.5 ? angle - 180 : angle < -90.5 ? angle + 180 : angle;
  // Arrow head at `p`, its sides running `way` along the line.
  const tick = (p: Px, way: number) =>
    `M${p.x + way * ux * 6 - uy * 3} ${p.y + way * uy * 6 + ux * 3}L${p.x} ${p.y}L${p.x + way * ux * 6 + uy * 3} ${p.y + way * uy * 6 - ux * 3}`;
  return (
    <g>
      {feet.map(([a, b], i) => (
        <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={INK.axis} strokeDasharray="2 3" />
      ))}
      <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={INK.strong} />
      {length > 16 && <path d={`${tick(from, 1)}${tick(to, -1)}`} fill="none" stroke={INK.strong} />}
      <text
        transform={`translate(${(from.x + to.x) / 2 + off.x}, ${(from.y + to.y) / 2 + off.y}) rotate(${upright})`}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={11}
        fontWeight={600}
        fill={INK.strong}
        stroke="#fff"
        strokeWidth={3}
        paintOrder="stroke"
      >
        {text}
      </text>
    </g>
  );
}
