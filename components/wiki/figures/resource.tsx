"use client";

import { useState } from "react";
import { DEFAULT_RAMP } from "@/lib/colorRamp";
import { ArrowDefs, C, Figure, Illustration, Legend, Plot, Range, Segmented, Stat, fmt, linear, path, figureMin } from "@/components/wiki/figures/kit";
import { TURBINES } from "./turbineData";
import { gamma, turbineByName, weibullCdf, weibullPdf } from "./wakeMath";

const RHO = 1.225;

/* ======================================================== workflow */

type Node = { id: string; label: string; sub: string; x: number; y: number; w?: number };
const NW = 120;
const NH = 46;
const NODES: Node[] = [
  { id: "loc", label: "Location", sub: "map pin", x: 8, y: 84 },
  { id: "res", label: "Wind resource", sub: "ECMWF → Weibull", x: 176, y: 22 },
  { id: "wt", label: "Turbine", sub: "preset or custom", x: 176, y: 150 },
  { id: "single", label: "Single Turbine", sub: "AEP · CF", x: 352, y: 22 },
  { id: "farm", label: "Wind Farm", sub: "layout + PyWake", x: 352, y: 150 },
  { id: "3d", label: "3D wakes", sub: "last farm step", x: 512, y: 150 },
  { id: "type", label: "Onshore or offshore", sub: "wakes and costs", x: 176, y: 240, w: 150 },
  { id: "money", label: "Financial", sub: "CAPEX · OPEX · IRR", x: 352, y: 240 },
];
const EDGES = [
  { d: "M128,107 C154,107 150,45 174,45", label: "site", lx: 150, ly: 70 },
  { d: "M296,45 L350,45", label: "wind rose", lx: 323, ly: 14 },
  { d: "M236,150 C236,110 330,96 358,70", label: "power curve", lx: 268, ly: 116 },
  { d: "M280,68 C300,120 320,165 350,165", label: "", lx: 0, ly: 0 },
  { d: "M296,184 L350,184", label: "P + Ct", lx: 323, ly: 206 },
  { d: "M472,173 L510,173", label: "same wake", lx: 491, ly: 142 },
  { d: "M300,240 C330,222 340,212 366,198", label: "", lx: 0, ly: 0 },
  { d: "M326,263 L350,263", label: "", lx: 0, ly: 0 },
  { d: "M412,196 L412,238", label: "energy, layout, cables", lx: 486, ly: 222 },
];

export function WindWorkflowDiagram() {
  return (
    <Illustration
      title="Fig. — What feeds what"
      caption="The wind resource (16 direction sectors, each with its own Weibull fit) and the turbine's power and thrust curves feed every result. Single Turbine adds them up for one machine. Wind Farm adds the layout and a wake model, and its last step draws the same wakes in 3D. Financial prices that farm. Onshore or offshore changes how long wakes last and what everything costs."
    >
      <svg viewBox="0 0 640 300" style={figureMin(640)} className="block h-auto w-full max-sm:min-w-(--figure-min)" role="img" aria-label="WindCatcher workflow diagram">
        <ArrowDefs id="wwf-arrow" />
        {EDGES.map((e, i) => (
          <g key={i}>
            <path d={e.d} fill="none" stroke={C.axis} strokeWidth={1.5} markerEnd="url(#wwf-arrow)" />
            {e.label && (
              <text x={e.lx} y={e.ly} textAnchor="middle" fontSize={10} fill={C.muted} className="font-mono" stroke={C.surface} strokeWidth={4} paintOrder="stroke">
                {e.label}
              </text>
            )}
          </g>
        ))}
        {NODES.map((n) => (
          <g key={n.id} transform={`translate(${n.x},${n.y})`}>
            <rect width={n.w ?? NW} height={NH} rx={3} fill={C.surface} stroke={C.axis} />
            <rect width={4} height={NH} rx={1} fill={["single", "farm", "money"].includes(n.id) ? C.green : C.blue} />
            <text x={14} y={19} fontSize={12.5} fontWeight={600} fill={C.ink}>
              {n.label}
            </text>
            <text x={14} y={35} fontSize={10.5} fill={C.muted}>
              {n.sub}
            </text>
          </g>
        ))}
      </svg>
    </Illustration>
  );
}

/* ====================================================== wind shear */

/** Mirrors backend `_shear_extrapolate`: α from the 10/100 m pair, clamped to
 * 0.05–0.4; extrapolate from 100 m for targets ≥ 55 m, else from 10 m. */
function shear(v10: number, v100: number) {
  const raw = Math.log(v100 / v10) / Math.log(10);
  const alpha = Math.min(0.4, Math.max(0.05, Number.isFinite(raw) ? raw : 0.14));
  const at = (h: number) => (h >= 55 ? v100 * Math.pow(h / 100, alpha) : v10 * Math.pow(h / 10, alpha));
  return { raw, alpha, at };
}

export function ShearFigure() {
  const [v10, setV10] = useState(5.5);
  const [v100, setV100] = useState(7.6);
  const [name, setName] = useState("V80");
  const t = turbineByName(name);
  const s = shear(v10, v100);
  const hub = s.at(t.hubHeightM);
  const lo = Math.max(1, t.hubHeightM - t.diameterM / 2);
  const hi = t.hubHeightM + t.diameterM / 2;
  const clamped = Math.abs(s.raw - s.alpha) > 1e-6;
  const hMax = 220;
  const vMax = Math.max(12, Math.ceil(s.at(hMax) + 1));

  const lower = Array.from({ length: 55 }, (_, i) => i + 1);
  const upper = Array.from({ length: hMax - 54 }, (_, i) => i + 55);

  return (
    <Figure
      title="Fig. — From two measurement heights to hub height"
      controls={
        <>
          <Range label="Speed at 10 m" value={v10} min={2} max={10} step={0.1} digits={1} unit=" m/s" onChange={setV10} />
          <Range label="Speed at 100 m" value={v100} min={3} max={14} step={0.1} digits={1} unit=" m/s" onChange={setV100} />
          <Segmented label="Turbine" value={name} onChange={setName} options={TURBINES.map((x) => ({ value: x.name, label: x.name }))} />
        </>
      }
      stats={
        <>
          <Stat label="Shear exponent α" value={fmt(s.alpha, 3)} hint={clamped ? `raw fit ${fmt(s.raw, 3)} → clamped` : "within 0.05–0.4"} />
          <Stat label={`Hub speed (${t.hubHeightM} m)`} value={fmt(hub, 2)} unit=" m/s" />
          <Stat label="Rotor bottom → top" value={`${fmt(s.at(lo), 1)} → ${fmt(s.at(hi), 1)}`} unit=" m/s" />
          <Stat label="Wind power vs 10 m" value={`×${fmt((hub / v10) ** 3, 2)}`} hint="(v_hub / v₁₀)³" />
        </>
      }
      caption="The same power law and clamp the backend uses (_shear_extrapolate): α is fit from the 10 m / 100 m pair and clamped to 0.05–0.4; heights ≥ 55 m extrapolate from 100 m, lower ones from 10 m. Push the 100 m speed far above the 10 m speed and the clamp kicks in — the profile then no longer passes through both measurements. Because power scales with v³, a modest speed gain at hub height is a large energy gain."
    >
      <Plot
        ariaLabel="Wind speed profile versus height"
        height={300}
        xDomain={[0, vMax]}
        yDomain={[0, hMax]}
        yTicks={[0, 50, 100, 150, 200]}
        xLabel="wind speed (m/s)"
        yLabel="height above ground (m)"
      >
        {({ x, y, iw }) => (
          <>
            <rect x={0} y={y(hi)} width={iw} height={y(lo) - y(hi)} fill={C.blue} opacity={0.08} />
            <text x={iw - 4} y={y(hi) + 12} textAnchor="end" fontSize={10.5} fill={C.ink}>
              {t.name} rotor ({t.diameterM} m)
            </text>
            <line x1={0} x2={iw} y1={y(t.hubHeightM)} y2={y(t.hubHeightM)} stroke={C.blue} strokeDasharray="3 3" opacity={0.6} />
            <path d={path(lower.map((h) => [x(s.at(h)), y(h)]))} stroke={C.ink} strokeWidth={2} fill="none" />
            <path d={path(upper.map((h) => [x(s.at(h)), y(h)]))} stroke={C.ink} strokeWidth={2} fill="none" />
            {[10, 100].map((h) => (
              <g key={h}>
                <circle cx={x(h === 10 ? v10 : v100)} cy={y(h)} r={5} fill={C.sun} stroke={C.surface} strokeWidth={2} />
                <text x={x(h === 10 ? v10 : v100) - 9} y={y(h) + 4} textAnchor="end" fontSize={10.5} fill={C.ink}>
                  model @ {h} m
                </text>
              </g>
            ))}
            <circle cx={x(hub)} cy={y(t.hubHeightM)} r={5.5} fill={C.blue} stroke={C.surface} strokeWidth={2} />
            <text x={x(hub) + 9} y={y(t.hubHeightM) - 6} fontSize={10.5} fontWeight={600} fill={C.ink}>
              hub {fmt(hub, 1)} m/s
            </text>
          </>
        )}
      </Plot>
      <Legend
        items={[
          { label: "Extrapolated profile v(h)", color: C.ink },
          { label: "Weather model heights", color: C.sun, kind: "dot" },
          { label: "Hub-height speed", color: C.blue, kind: "dot" },
          { label: "Rotor swept height", color: C.blue, kind: "area" },
        ]}
      />
    </Figure>
  );
}

/* ================================================== Weibull explorer */

export function WeibullFigure() {
  const [A, setA] = useState(8);
  const [k, setK] = useState(2);
  const vs = Array.from({ length: 301 }, (_, i) => i * 0.1);
  const mean = A * gamma(1 + 1 / k);
  const pd = 0.5 * RHO * A ** 3 * gamma(1 + 3 / k);
  const m3 = A ** 3 * gamma(1 + 3 / k);
  const energy = (v: number) => (v ** 3 * weibullPdf(v, A, k)) / m3;
  const yMax = Math.max(...vs.map((v) => Math.max(weibullPdf(v, A, k), energy(v)))) * 1.1;
  const peakE = vs.reduce((b, v) => (energy(v) > energy(b) ? v : b), 0);

  return (
    <Figure
      title="Fig. — Weibull distribution: how often vs how much energy"
      controls={
        <>
          <Range label="Scale A" value={A} min={3} max={14} step={0.1} digits={1} unit=" m/s" onChange={setA} />
          <Range label="Shape k" value={k} min={1.2} max={4} step={0.05} digits={2} onChange={setK} />
        </>
      }
      stats={
        <>
          <Stat label="Mean speed" value={fmt(mean, 2)} unit=" m/s" hint="A·Γ(1+1/k)" />
          <Stat label="Hours below 3 m/s" value={fmt(weibullCdf(3, A, k) * 100, 0)} unit="%" />
          <Stat label="Most energetic speed" value={fmt(peakE, 1)} unit=" m/s" />
          <Stat label="Power density" value={fmt(pd, 0)} unit=" W/m²" hint="½ρA³Γ(1+3/k)" />
        </>
      }
      caption="Blue: the share of hours at each wind speed. Orange: the share of the wind's kinetic energy carried at each speed (v³ × frequency, normalized). Energy sits well to the right of the typical speed — rare strong winds carry a large part of the yield — which is why a small change in A moves AEP so much, and why lower k (gustier wind) raises power density at the same mean."
    >
      <Plot
        ariaLabel="Weibull probability and energy distribution"
        height={230}
        xDomain={[0, 30]}
        yDomain={[0, yMax]}
        yFmt={(v) => fmt(v, 2)}
        xLabel="wind speed (m/s)"
        yLabel="share per m/s"
        hover={(v) => ({
          x: v,
          title: `${fmt(v, 1)} m/s`,
          rows: [
            { label: "Frequency", value: `${fmt(weibullPdf(v, A, k) * 100, 1)}%/(m/s)`, color: C.blue, y: weibullPdf(v, A, k) },
            { label: "Energy share", value: `${fmt(energy(v) * 100, 1)}%/(m/s)`, color: C.sun, y: energy(v) },
            { label: "Exceeded", value: `${fmt((1 - weibullCdf(v, A, k)) * 100, 1)}% of hours` },
          ],
        })}
      >
        {({ x, y, ih }) => {
          const f = vs.map((v) => [x(v), y(weibullPdf(v, A, k))] as [number, number]);
          const e = vs.map((v) => [x(v), y(energy(v))] as [number, number]);
          return (
            <>
              <path d={`${path(f)}L${x(30)},${ih}L${x(0)},${ih}Z`} fill={C.blue} opacity={0.1} />
              <path d={path(f)} stroke={C.blue} strokeWidth={2} fill="none" />
              <path d={`${path(e)}L${x(30)},${ih}L${x(0)},${ih}Z`} fill={C.sun} opacity={0.1} />
              <path d={path(e)} stroke={C.sun} strokeWidth={2} fill="none" />
              <line x1={x(mean)} x2={x(mean)} y1={0} y2={ih} stroke={C.ink} strokeDasharray="3 3" opacity={0.6} />
              <text x={x(mean) + 4} y={10} fontSize={10.5} fill={C.ink}>
                mean {fmt(mean, 1)}
              </text>
            </>
          );
        }}
      </Plot>
      <Legend
        items={[
          { label: "Frequency of wind speed f(v)", color: C.blue },
          { label: "Share of wind energy ∝ v³·f(v)", color: C.sun },
        ]}
      />
    </Figure>
  );
}

/* ======================================================== wind rose */

const COMPASS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
// Mock west-south-westerly climate; 16 sectors starting at N, clockwise.
const SECTOR_FREQ = [4, 3, 3, 3, 4, 5, 6, 5, 6, 7, 8, 10, 11, 9, 7, 5].map((v, _i, a) => v / a.reduce((s, x) => s + x, 0));
const SECTOR_A = [6.0, 5.5, 5.5, 5.8, 6.2, 6.8, 7.4, 7.0, 7.5, 8.2, 9.0, 9.8, 10.2, 9.4, 8.0, 6.8];
const SECTOR_K = [1.9, 1.8, 1.9, 2.0, 2.0, 2.1, 2.2, 2.1, 2.2, 2.3, 2.3, 2.4, 2.4, 2.3, 2.1, 2.0];
const BINS = [
  { lo: 0, hi: 4, label: "0–4 m/s" },
  { lo: 4, hi: 8, label: "4–8" },
  { lo: 8, hi: 12, label: "8–12" },
  { lo: 12, hi: Infinity, label: "> 12" },
];
const BIN_COLORS = [DEFAULT_RAMP[1], DEFAULT_RAMP[2], DEFAULT_RAMP[3], DEFAULT_RAMP[4]];

const ROSE_VS = Array.from({ length: 251 }, (_, i) => i * 0.1);
const ROSE_MIX = ROSE_VS.map((v) => SECTOR_FREQ.reduce((a, f, i) => a + f * weibullPdf(v, SECTOR_A[i], SECTOR_K[i]), 0));

function wedge(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number) {
  // compass angles (0 = up, clockwise)
  // rounded so server- and client-rendered paths match exactly
  const p = (r: number, a: number) => [cx + r * Math.sin((a * Math.PI) / 180), cy - r * Math.cos((a * Math.PI) / 180)].map((v) => Math.round(v * 100) / 100);
  const [x0, y0] = p(r0, a0);
  const [x1, y1] = p(r1, a0);
  const [x2, y2] = p(r1, a1);
  const [x3, y3] = p(r0, a1);
  return `M${x0},${y0}L${x1},${y1}A${r1},${r1} 0 0 1 ${x2},${y2}L${x3},${y3}A${r0},${r0} 0 0 0 ${x0},${y0}Z`;
}

export function WindRoseFigure() {
  const [sel, setSel] = useState(12);
  const cx = 170;
  const cy = 170;
  const R = 140;
  const maxF = Math.max(...SECTOR_FREQ);
  const r = linear(0, maxF, 0, R);
  const A = SECTOR_A[sel];
  const k = SECTOR_K[sel];
  const vs = ROSE_VS;
  const mix = ROSE_MIX;
  const yMax = Math.max(...vs.map((v) => weibullPdf(v, A, k)), ...mix) * 1.1;

  return (
    <Figure
      title="Fig. — Wind rose → one Weibull per sector"
      stats={
        <>
          <Stat label="Sector" value={`${COMPASS[sel]} (${sel * 22.5}°)`} hint="wind blowing FROM" />
          <Stat label="Frequency p_i" value={fmt(SECTOR_FREQ[sel] * 100, 1)} unit="%" />
          <Stat label="Weibull A / k" value={`${fmt(A, 1)} / ${fmt(k, 1)}`} />
          <Stat label="Sector mean" value={fmt(A * gamma(1 + 1 / k), 2)} unit=" m/s" />
        </>
      }
      caption="Mock climate with a dominant west-south-westerly. Each wedge's length is how often the wind blows from that sector; its colour bands split those hours by speed. Click a wedge: the right-hand chart shows that sector's own Weibull fit — exactly the (p_i, A_i, k_i) triplet PyWake's UniformWeibullSite receives — against the all-direction mix."
    >
      <div className="grid grid-cols-1 gap-2 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <svg viewBox="0 0 340 350" className="block h-auto w-full" role="img" aria-label="Wind rose with 16 sectors, clickable">
          {[0.25, 0.5, 0.75, 1].map((q) => (
            <g key={q}>
              <circle cx={cx} cy={cy} r={R * q} fill="none" stroke={C.grid} />
              <text x={cx + 3} y={cy - R * q + 11} fontSize={9.5} fill={C.muted} className="font-mono">
                {fmt(maxF * q * 100, 0)}%
              </text>
            </g>
          ))}
          {SECTOR_FREQ.map((f, i) => {
            const a0 = i * 22.5 - 10;
            const a1 = i * 22.5 + 10;
            let acc = 0;
            return (
              <g key={i} onClick={() => setSel(i)} className="cursor-pointer" opacity={sel === i ? 1 : 0.8}>
                <path d={wedge(cx, cy, 0, R + 4, a0 - 1, a1 + 1)} fill="transparent" />
                {BINS.map((b, bi) => {
                  const share = weibullCdf(b.hi, SECTOR_A[i], SECTOR_K[i]) - weibullCdf(b.lo, SECTOR_A[i], SECTOR_K[i]);
                  const r0 = r(acc);
                  acc += f * share;
                  const r1 = r(acc);
                  return r1 - r0 > 0.5 ? <path key={bi} d={wedge(cx, cy, r0 + (bi ? 1 : 0), r1, a0, a1)} fill={BIN_COLORS[bi]} /> : null;
                })}
                {sel === i && <path d={wedge(cx, cy, 0, r(f) + 2, a0 - 1, a1 + 1)} fill="none" stroke={C.ink} strokeWidth={1.5} />}
              </g>
            );
          })}
          {["N", "E", "S", "W"].map((d, i) => {
            const a = (i * 90 * Math.PI) / 180;
            return (
              <text key={d} x={Math.round(cx + (R + 16) * Math.sin(a))} y={Math.round(cy - (R + 16) * Math.cos(a) + 4)} textAnchor="middle" fontSize={12} fontWeight={600} fill={C.ink}>
                {d}
              </text>
            );
          })}
        </svg>
        <div>
          <Plot
            ariaLabel="Weibull distribution for selected sector versus all directions"
            width={420}
            height={300}
            xDomain={[0, 25]}
            yDomain={[0, yMax]}
            yFmt={(v) => fmt(v, 2)}
            xLabel="wind speed (m/s)"
            yLabel="probability density"
            hover={(v) => {
              const i = Math.min(250, Math.max(0, Math.round(v * 10)));
              return {
                x: vs[i],
                title: `${fmt(vs[i], 1)} m/s`,
                rows: [
                  { label: `${COMPASS[sel]} sector`, value: fmt(weibullPdf(vs[i], A, k), 3), color: C.blue, y: weibullPdf(vs[i], A, k) },
                  { label: "All directions", value: fmt(mix[i], 3), color: C.ghost, y: mix[i] },
                ],
              };
            }}
          >
            {({ x, y, ih }) => {
              const f = vs.map((v) => [x(v), y(weibullPdf(v, A, k))] as [number, number]);
              return (
                <>
                  <path d={path(vs.map((v, i) => [x(v), y(mix[i])]))} stroke={C.ghost} strokeWidth={2} strokeDasharray="4 3" fill="none" />
                  <path d={`${path(f)}L${x(25)},${ih}L${x(0)},${ih}Z`} fill={C.blue} opacity={0.1} />
                  <path d={path(f)} stroke={C.blue} strokeWidth={2} fill="none" />
                </>
              );
            }}
          </Plot>
        </div>
      </div>
      <Legend
        items={[
          ...BINS.map((b, i) => ({ label: b.label, color: BIN_COLORS[i], kind: "bar" as const })),
          { label: "Selected sector Weibull", color: C.blue },
          { label: "All directions", color: C.ghost, kind: "dash" as const },
        ]}
      />
    </Figure>
  );
}
