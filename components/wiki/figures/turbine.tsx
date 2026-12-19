"use client";

import { useState } from "react";
import { C, Figure, Legend, Plot, Range, Segmented, Stat, fmt, path } from "@/components/wiki/figures/kit";
import { TURBINES, WS } from "./turbineData";
import { gamma, interpCurve, turbineByName, weibullCdf, weibullPdf } from "./wakeMath";

const RHO = 1.225;
const BETZ = 16 / 27;
const T_COLORS: Record<string, string> = { V52: C.green, V80: C.blue, IEA37: C.sun, DTU10MW: C.red };

/** Same cubic-ramp + generic-Ct model as the backend's build_parametric_turbine(). */
const CT_FRAC = [0.0, 0.05, 0.35, 0.75, 1.0, 1.15, 10.0];
const CT_VAL = [0.1, 0.8, 0.8, 0.7, 0.45, 0.15, 0.1];
function parametric(ratedKw: number, cutIn: number, rated: number, cutOut: number) {
  const power = WS.map((v) => (v >= cutIn && v < rated ? ratedKw * ((v - cutIn) / (rated - cutIn)) ** 3 : v >= rated && v <= cutOut ? ratedKw : 0));
  const ct = WS.map((v) => {
    if (v < cutIn || v > cutOut) return 0;
    const f = Math.max(0, (v - cutIn) / Math.max(cutOut - cutIn, 1e-6));
    let i = 0;
    while (i < CT_FRAC.length - 2 && f > CT_FRAC[i + 1]) i++;
    const t = (f - CT_FRAC[i]) / (CT_FRAC[i + 1] - CT_FRAC[i]);
    return CT_VAL[i] + t * (CT_VAL[i + 1] - CT_VAL[i]);
  });
  return { power, ct };
}

export function PowerCurveFigure() {
  const [name, setName] = useState("V80");
  const [norm, setNorm] = useState<"pct" | "kw">("pct");
  const [showParam, setShowParam] = useState<"off" | "on">("off");
  const t = turbineByName(name);
  const area = (Math.PI * t.diameterM ** 2) / 4;
  const par = parametric(t.ratedKw, t.cutInMs, t.ratedMs, t.cutOutMs);
  const scale = (tb: { ratedKw: number }) => (norm === "pct" ? 100 / tb.ratedKw : 1);
  const yMax = norm === "pct" ? 110 : t.ratedKw * 1.12;
  const shown = norm === "pct" ? TURBINES : [t];
  const cp = WS.map((v, i) => (v > 0 ? (t.powerKw[i] * 1000) / (0.5 * RHO * area * v ** 3) : 0));
  const cpMaxIdx = cp.reduce((b, c, i) => (c > cp[b] ? i : b), 0);

  const hoverRow = (v: number) => Math.min(WS.length - 1, Math.max(0, Math.round(v * 2)));

  return (
    <Figure
      title="Fig. — Real PyWake power, thrust and efficiency curves"
      controls={
        <>
          <Segmented label="Turbine" value={name} onChange={setName} options={TURBINES.map((x) => ({ value: x.name, label: x.name }))} />
          <Segmented
            label="Power axis"
            value={norm}
            onChange={setNorm}
            options={[
              { value: "pct", label: "% of rated (all)" },
              { value: "kw", label: "kW (selected)" },
            ]}
          />
          <Segmented
            label="Custom-turbine approximation"
            value={showParam}
            onChange={setShowParam}
            options={[
              { value: "off", label: "Hide" },
              { value: "on", label: "Show" },
            ]}
          />
        </>
      }
      stats={
        <>
          <Stat label="Rated power" value={fmt(t.ratedKw)} unit=" kW" />
          <Stat label="Rotor D / hub" value={`${fmt(t.diameterM)} / ${fmt(t.hubHeightM)}`} unit=" m" />
          <Stat label="Cut-in · rated · cut-out" value={`${fmt(t.cutInMs, 1)} · ${fmt(t.ratedMs, 1)} · ${fmt(t.cutOutMs, 1)}`} unit=" m/s" />
          <Stat label="Specific power" value={fmt((t.ratedKw * 1000) / area, 0)} unit=" W/m²" hint="rated ÷ swept area" />
          <Stat label="Peak Cp" value={fmt(cp[cpMaxIdx], 2)} hint={`at ${fmt(WS[cpMaxIdx], 1)} m/s · Betz 0.59`} />
        </>
      }
      caption="Curves are a snapshot of the backend's four PyWake presets. Top: power — zero below cut-in (region I), a roughly cubic climb (II), a pitch-controlled plateau (III), shut-down past cut-out (IV). Middle: thrust coefficient Ct, the input that drives every wake model — high in region II, shed by pitching in III. Bottom: power coefficient Cp = P ÷ (½ρAv³), the fraction of the wind's power captured, which can never exceed the Betz limit of 16/27. 'Show' overlays the cubic-ramp + generic-Ct curves the custom-turbine builder generates from the same headline numbers."
    >
      <Plot
        ariaLabel="Power curves"
        height={230}
        xDomain={[0, 26]}
        yDomain={[0, yMax]}
        yFmt={(v) => (norm === "pct" ? `${v}%` : fmt(v))}
        xLabel="hub wind speed (m/s)"
        yLabel={norm === "pct" ? "power (% of rated)" : "power (kW)"}
        hover={(v) => {
          const i = hoverRow(v);
          return {
            x: WS[i],
            title: `${fmt(WS[i], 1)} m/s`,
            rows: shown.map((tb) => ({
              label: tb.name,
              value: norm === "pct" ? `${fmt((tb.powerKw[i] / tb.ratedKw) * 100, 0)}%` : `${fmt(tb.powerKw[i])} kW`,
              color: T_COLORS[tb.name],
              y: tb.powerKw[i] * scale(tb),
            })),
          };
        }}
      >
        {({ x, y, ih }) => (
          <>
            {[
              { a: 0, b: t.cutInMs, l: "I" },
              { a: t.cutInMs, b: t.ratedMs, l: "II" },
              { a: t.ratedMs, b: t.cutOutMs, l: "III" },
              { a: t.cutOutMs, b: 26, l: "IV" },
            ].map((r, i) => (
              <g key={r.l}>
                {i % 2 === 1 && <rect x={x(r.a)} y={0} width={x(r.b) - x(r.a)} height={ih} fill={C.sky} />}
                <text x={(x(r.a) + x(r.b)) / 2} y={12} textAnchor="middle" fontSize={10.5} fill={C.muted} className="font-mono">
                  {r.l}
                </text>
              </g>
            ))}
            {shown.map((tb) => (
              <path
                key={tb.name}
                d={path(WS.map((v, i) => [x(v), y(tb.powerKw[i] * scale(tb))]))}
                stroke={T_COLORS[tb.name]}
                strokeWidth={tb.name === name ? 2.5 : 1.5}
                opacity={tb.name === name ? 1 : 0.55}
                fill="none"
              />
            ))}
            {showParam === "on" && (
              <path d={path(WS.map((v, i) => [x(v), y(par.power[i] * scale(t))]))} stroke={C.ink} strokeWidth={1.5} strokeDasharray="4 3" fill="none" />
            )}
            {[t.cutInMs, t.ratedMs, t.cutOutMs].map((v, i) => (
              <circle key={i} cx={x(v)} cy={y(interpCurve(t.powerKw, v - (i === 2 ? 0.26 : 0)) * scale(t))} r={4.5} fill={T_COLORS[t.name]} stroke={C.surface} strokeWidth={2} />
            ))}
          </>
        )}
      </Plot>
      <Plot
        ariaLabel="Thrust coefficient curve"
        height={150}
        xDomain={[0, 26]}
        yDomain={[0, 1]}
        yTicks={[0, 0.5, 1]}
        yFmt={(v) => fmt(v, 1)}
        yLabel={`thrust coefficient Ct · ${t.name}`}
        hover={(v) => {
          const i = hoverRow(v);
          return {
            x: WS[i],
            title: `${fmt(WS[i], 1)} m/s`,
            rows: [
              { label: "Ct", value: fmt(t.ct[i], 3), color: T_COLORS[t.name], y: t.ct[i] },
              ...(showParam === "on" ? [{ label: "Generic Ct", value: fmt(par.ct[i], 3), color: C.ink, y: par.ct[i] }] : []),
            ],
          };
        }}
      >
        {({ x, y }) => (
          <>
            <path d={path(WS.map((v, i) => [x(v), y(t.ct[i])]))} stroke={T_COLORS[t.name]} strokeWidth={2} fill="none" />
            {showParam === "on" && <path d={path(WS.map((v, i) => [x(v), y(par.ct[i])]))} stroke={C.ink} strokeWidth={1.5} strokeDasharray="4 3" fill="none" />}
          </>
        )}
      </Plot>
      <Plot
        ariaLabel="Power coefficient curve with Betz limit"
        height={150}
        xDomain={[0, 26]}
        yDomain={[0, 0.7]}
        yTicks={[0, 0.2, 0.4, 0.6]}
        yFmt={(v) => fmt(v, 1)}
        xLabel="hub wind speed (m/s)"
        yLabel={`power coefficient Cp · ${t.name}`}
        hover={(v) => {
          const i = hoverRow(v);
          return { x: WS[i], title: `${fmt(WS[i], 1)} m/s`, rows: [{ label: "Cp", value: fmt(cp[i], 3), color: T_COLORS[t.name], y: cp[i] }] };
        }}
      >
        {({ x, y, iw }) => (
          <>
            <line x1={0} x2={iw} y1={y(BETZ)} y2={y(BETZ)} stroke={C.red} strokeWidth={1.5} />
            <text x={iw - 4} y={y(BETZ) - 5} textAnchor="end" fontSize={10.5} fill={C.ink}>
              Betz limit 16/27 ≈ 0.593
            </text>
            <path d={path(WS.map((v, i) => [x(v), y(Math.min(cp[i], 0.7))]))} stroke={T_COLORS[t.name]} strokeWidth={2} fill="none" />
          </>
        )}
      </Plot>
      <Legend
        items={[
          ...shown.map((tb) => ({ label: tb.label, color: T_COLORS[tb.name] })),
          ...(showParam === "on" ? [{ label: "Custom-builder approximation", color: C.ink, kind: "dash" as const }] : []),
        ]}
      />
    </Figure>
  );
}

/* ============================================================= AEP */

const FINE = Array.from({ length: 261 }, (_, i) => i * 0.1);

export function AepFigure() {
  const [name, setName] = useState("V80");
  const [A, setA] = useState(8);
  const [k, setK] = useState(2);
  const t = turbineByName(name);

  const rows = FINE.map((v) => {
    const f = weibullPdf(v, A, k);
    const p = interpCurve(t.powerKw, v);
    return { v, f, p, e: (8760 * f * p) / 1000 }; // MWh per (m/s)
  });
  const aep = rows.reduce((a, r) => a + r.e * 0.1, 0);
  const cf = (aep * 1000) / (t.ratedKw * 8760);
  const hrsBelow = weibullCdf(t.cutInMs, A, k) * 8760;
  const hrsRated = (weibullCdf(t.cutOutMs, A, k) - weibullCdf(t.ratedMs, A, k)) * 8760;
  const peak = rows.reduce((b, r) => (r.e > b.e ? r : b), rows[0]);
  const fMax = Math.max(...rows.map((r) => r.f)) * 1.12;
  const eMax = Math.max(...rows.map((r) => r.e)) * 1.15 || 1;
  const mean = A * gamma(1 + 1 / k);
  const pick = (v: number) => rows[Math.min(rows.length - 1, Math.max(0, Math.round(v * 10)))];

  return (
    <Figure
      title="Fig. — AEP = frequency × power, integrated"
      controls={
        <>
          <Segmented label="Turbine" value={name} onChange={setName} options={TURBINES.map((x) => ({ value: x.name, label: x.name }))} />
          <Range label="Weibull A" value={A} min={4} max={13} step={0.1} digits={1} unit=" m/s" onChange={setA} />
          <Range label="Weibull k" value={k} min={1.2} max={3.5} step={0.05} digits={2} onChange={setK} />
        </>
      }
      stats={
        <>
          <Stat label="AEP" value={fmt(aep, 0)} unit=" MWh/yr" />
          <Stat label="Capacity factor" value={fmt(cf * 100, 1)} unit="%" />
          <Stat label="Mean speed" value={fmt(mean, 2)} unit=" m/s" />
          <Stat label="Idle (below cut-in)" value={fmt(hrsBelow)} unit=" h/yr" />
          <Stat label="At rated power" value={fmt(hrsRated)} unit=" h/yr" />
        </>
      }
      caption={`A single-sector version of the AEP integral (the app sums this over all 16 sectors, weighted by p_i). Top: how many hours per year the wind blows at each speed. Middle: what the turbine produces at that speed. Bottom: their product × 8760 h — the energy each wind speed contributes. The area under the bottom curve is the AEP. Most energy comes from winds around ${fmt(peak.v, 1)} m/s here, well above the mean — so a turbine with a lower rated speed (IEA37) earns a much higher capacity factor at a moderate site.`}
    >
      <Plot
        ariaLabel="Wind speed frequency"
        height={130}
        xDomain={[0, 26]}
        yDomain={[0, fMax * 8760]}
        yTicks={[0, Math.round((fMax * 8760) / 2 / 100) * 100]}
        yLabel="hours per year per m/s"
        hover={(v) => {
          const r = pick(v);
          return { x: r.v, title: `${fmt(r.v, 1)} m/s`, rows: [{ label: "Hours/yr per m/s", value: fmt(r.f * 8760), color: C.blue, y: r.f * 8760 }] };
        }}
      >
        {({ x, y, ih }) => {
          const pts = rows.map((r) => [x(r.v), y(r.f * 8760)] as [number, number]);
          return (
            <>
              <path d={`${path(pts)}L${x(26)},${ih}L${x(0)},${ih}Z`} fill={C.blue} opacity={0.12} />
              <path d={path(pts)} stroke={C.blue} strokeWidth={2} fill="none" />
            </>
          );
        }}
      </Plot>
      <Plot
        ariaLabel="Turbine power curve"
        height={120}
        xDomain={[0, 26]}
        yDomain={[0, t.ratedKw * 1.15]}
        yTicks={[0, t.ratedKw]}
        yFmt={(v) => fmt(v)}
        yLabel="power (kW)"
        hover={(v) => {
          const r = pick(v);
          return { x: r.v, title: `${fmt(r.v, 1)} m/s`, rows: [{ label: "Power", value: `${fmt(r.p)} kW`, color: C.sun, y: r.p }] };
        }}
      >
        {({ x, y }) => <path d={path(rows.map((r) => [x(r.v), y(r.p)]))} stroke={C.sun} strokeWidth={2} fill="none" />}
      </Plot>
      <Plot
        ariaLabel="Energy contribution per wind speed"
        height={160}
        xDomain={[0, 26]}
        yDomain={[0, eMax]}
        yFmt={(v) => fmt(v)}
        xLabel="hub wind speed (m/s)"
        yLabel="MWh/yr per m/s"
        hover={(v) => {
          const r = pick(v);
          const below = rows.filter((q) => q.v <= r.v).reduce((a, q) => a + q.e * 0.1, 0);
          return {
            x: r.v,
            title: `${fmt(r.v, 1)} m/s`,
            rows: [
              { label: "Energy density", value: `${fmt(r.e, 0)} MWh/(m/s)`, color: C.green, y: r.e },
              { label: "AEP from winds ≤ this", value: `${fmt((below / aep) * 100, 0)}%` },
            ],
          };
        }}
      >
        {({ x, y, ih }) => {
          const pts = rows.map((r) => [x(r.v), y(r.e)] as [number, number]);
          return (
            <>
              <path d={`${path(pts)}L${x(26)},${ih}L${x(0)},${ih}Z`} fill={C.green} opacity={0.15} />
              <path d={path(pts)} stroke={C.green} strokeWidth={2} fill="none" />
              <line x1={x(mean)} x2={x(mean)} y1={0} y2={ih} stroke={C.ink} strokeDasharray="3 3" opacity={0.5} />
              <text x={x(mean) - 4} y={10} textAnchor="end" fontSize={10.5} fill={C.ink}>
                mean wind
              </text>
              <text x={x(peak.v) + 6} y={y(peak.e) - 4} fontSize={10.5} fill={C.ink}>
                area = {fmt(aep, 0)} MWh
              </text>
            </>
          );
        }}
      </Plot>
    </Figure>
  );
}
