"use client";

import { useMemo, useState } from "react";
import { WAKE_RAMP } from "@/lib/colorRamp";
import { generateGrid } from "@/lib/layoutGrid";
import { ArrowDefs, C, Figure, Illustration, Legend, Plot, Range, Segmented, Stat, fmt, linear, path, figureMin } from "@/components/wiki/figures/kit";
import { ColorBar, Heatmap } from "./Heatmap";
import { WAKE_MODELS, downwind, fieldSpeed, interpCurve, solveFarm, turbineByName, wakeDeficit, type WakeModelKey } from "./wakeMath";

const MODEL_COLORS: Record<WakeModelKey, string> = { NOJ: C.blue, Bastankhah: C.sun, IEA37: C.green };
const V80 = turbineByName("V80");
/** Speed-ratio → ramp position, same light = slow convention as the 2D heatmaps. */
const ratioT = (r: number) => Math.min(1, Math.max(0, (r - 0.4) / 0.6));

/* =============================================== single-turbine models */

const X0 = -1;
const X1 = 16;
const Y1 = 2.5;
const NX1 = 240;
const NY1 = 72;

function singleField(model: WakeModelKey, ct: number, at: "land" | "sea"): Float32Array {
  const D = V80.diameterM;
  const out = new Float32Array(NX1 * NY1);
  for (let j = 0; j < NY1; j++) {
    const yD = Y1 - ((j + 0.5) / NY1) * 2 * Y1;
    for (let i = 0; i < NX1; i++) {
      const xD = X0 + ((i + 0.5) / NX1) * (X1 - X0);
      out[j * NX1 + i] = ratioT(1 - wakeDeficit(model, ct, D, xD * D, Math.abs(yD) * D, at));
    }
  }
  return out;
}

export function WakeModelFigure() {
  const [model, setModel] = useState<WakeModelKey>("NOJ");
  const [at, setAt] = useState<"land" | "sea">("land");
  const [ws, setWs] = useState(8);
  const [sec, setSec] = useState(6);
  const D = V80.diameterM;
  const ct = interpCurve(V80.ct, ws);

  const nx = NX1;
  const ny = NY1;
  const field = useMemo(() => singleField(model, ct, at), [model, ct, at]);

  const W = 640;
  const mapX = 40;
  const mapW = 560;
  const mapH = (mapW * (2 * Y1)) / (X1 - X0);
  const mx = linear(X0, X1, mapX, mapX + mapW);
  const my = linear(Y1, -Y1, 14, 14 + mapH);
  const xs = Array.from({ length: 156 }, (_, i) => 0.5 + i * 0.1);
  const rs = Array.from({ length: 121 }, (_, i) => -3 + i * 0.05);

  return (
    <Figure
      title="Fig. — One V80's wake under three models"
      controls={
        <>
          <Segmented label="Heatmap model" value={model} onChange={setModel} options={WAKE_MODELS.map((m) => ({ value: m.key, label: m.label }))} />
          <Segmented label="Jensen's wake decay" value={at} onChange={setAt} options={[{ value: "land", label: "Land, 0.075" }, { value: "sea", label: "Sea, 0.05" }]} />
          <Range label="Free-stream speed" value={ws} min={4} max={20} step={0.5} digits={1} unit=" m/s" onChange={setWs} />
          <Range label="Cross-section at" value={sec} min={2} max={15} step={0.5} digits={1} unit=" D" onChange={setSec} />
        </>
      }
      stats={
        <>
          <Stat label="V80 thrust Ct" value={fmt(ct, 2)} hint="from the real Ct curve" />
          {WAKE_MODELS.map((m) => (
            <Stat key={m.key} label={`${m.label} @ ${fmt(sec, 1)}D`} value={fmt((1 - wakeDeficit(m.key, ct, D, sec * D, 0, at)) * 100, 0)} unit="% of U" />
          ))}
        </>
      }
      caption="Top view, wind from the left. Jensen assumes a top-hat wake — the same deficit everywhere inside a straight-edged cone, nothing outside. At sea the cone widens more slowly, so the wake stays strong for longer. The two Gaussian models spread the deficit as a bell curve: deeper on the centreline, softer at the edges, and wider. Raise the wind speed and Ct falls (the turbine pitches its blades), so every wake weakens — which is why wake losses shrink in strong winds. These far-wake models aren't meant for the first ~2 D (grey band) — Bastankhah's formula even saturates to a full stop there. Formulas re-implemented from PyWake with the simulator's settings. Larsen (GCL) is not drawn here."
    >
      <svg viewBox={`0 0 ${W} ${mapH + 80}`} style={figureMin(W)} className="block h-auto w-full max-sm:min-w-(--figure-min)" role="img" aria-label="Top-view wake heatmap behind one turbine">
        <ArrowDefs id="wm-arrow" color={C.ink} />
        <Heatmap x={mapX} y={14} width={mapW} height={mapH} nx={nx} ny={ny} values={field} />
        <line x1={mx(0)} x2={mx(0)} y1={my(0.5)} y2={my(-0.5)} stroke={C.ink} strokeWidth={4} strokeLinecap="round" />
        <line x1={mx(sec)} x2={mx(sec)} y1={14} y2={14 + mapH} stroke={C.ink} strokeDasharray="4 3" />
        <text x={mx(sec) + 4} y={26} fontSize={10.5} fill={C.ink}>
          section
        </text>
        <path d={`M${mapX - 34},${my(0)} L${mapX - 6},${my(0)}`} stroke={C.ink} strokeWidth={1.5} markerEnd="url(#wm-arrow)" />
        <text x={mapX - 34} y={my(0) - 6} fontSize={10} fill={C.ink}>
          U
        </text>
        {[0, 4, 8, 12, 16].map((d) => (
          <text key={d} x={mx(d)} y={14 + mapH + 14} textAnchor="middle" fontSize={10} fill={C.muted} className="font-mono">
            {d}
          </text>
        ))}
        <text x={mapX} y={14 + mapH + 30} fontSize={10.5} fill={C.muted}>
          distance downwind, in rotor diameters D (1 D = {D} m)
        </text>
        <ColorBar x={W - 200} y={mapH + 56} width={160} labels={["0.4U", "0.7U", "U"]} title="effective wind speed" />
      </svg>
      <div className="grid grid-cols-1 gap-1 md:grid-cols-2">
        <Plot
          ariaLabel="Centreline wind speed recovery versus distance"
          width={420}
          height={220}
          xDomain={[0, 16]}
          yDomain={[0, 1]}
          yTicks={[0, 0.25, 0.5, 0.75, 1]}
          yFmt={(v) => `${Math.round(v * 100)}%`}
          xLabel="distance downwind (D)"
          yLabel="centreline speed (% of U)"
          hover={(xd) => ({
            x: xd,
            title: `${fmt(xd, 1)} D downwind`,
            rows: WAKE_MODELS.map((m) => {
              const v = xd > 0 ? 1 - wakeDeficit(m.key, ct, D, xd * D, 0, at) : 1;
              return { label: m.label, value: `${fmt(v * 100, 0)}%`, color: MODEL_COLORS[m.key], y: v };
            }),
          })}
        >
          {({ x, y, ih }) => (
            <>
              <rect x={x(0)} y={0} width={x(2) - x(0)} height={ih} fill={C.grid} />
              <text x={x(1)} y={ih - 6} textAnchor="middle" fontSize={9.5} fill={C.muted}>
                near wake
              </text>
              <line x1={x(sec)} x2={x(sec)} y1={0} y2={ih} stroke={C.ink} strokeDasharray="3 3" opacity={0.5} />
              {WAKE_MODELS.map((m) => (
                <path key={m.key} d={path(xs.map((xd) => [x(xd), y(1 - wakeDeficit(m.key, ct, D, xd * D, 0, at))]))} stroke={MODEL_COLORS[m.key]} strokeWidth={2} fill="none" />
              ))}
            </>
          )}
        </Plot>
        <Plot
          ariaLabel="Cross-wake speed profile at the section"
          width={420}
          height={220}
          xDomain={[-3, 3]}
          yDomain={[0, 1]}
          yTicks={[0, 0.25, 0.5, 0.75, 1]}
          yFmt={(v) => `${Math.round(v * 100)}%`}
          xLabel={`crosswind offset (D) at ${fmt(sec, 1)} D`}
          yLabel="speed (% of U)"
          hover={(r) => ({
            x: r,
            title: `${fmt(r, 2)} D off-axis`,
            rows: WAKE_MODELS.map((m) => {
              const v = 1 - wakeDeficit(m.key, ct, D, sec * D, Math.abs(r) * D, at);
              return { label: m.label, value: `${fmt(v * 100, 0)}%`, color: MODEL_COLORS[m.key], y: v };
            }),
          })}
        >
          {({ x, y }) => (
            <>
              <rect x={x(-0.5)} y={y(1)} width={x(0.5) - x(-0.5)} height={y(0) - y(1)} fill={C.sky} />
              <text x={x(0)} y={y(0.05)} textAnchor="middle" fontSize={10} fill={C.muted}>
                rotor
              </text>
              {WAKE_MODELS.map((m) => (
                <path key={m.key} d={path(rs.map((r) => [x(r), y(1 - wakeDeficit(m.key, ct, D, sec * D, Math.abs(r) * D, at))]))} stroke={MODEL_COLORS[m.key]} strokeWidth={2} fill="none" />
              ))}
            </>
          )}
        </Plot>
      </div>
      <Legend items={WAKE_MODELS.map((m) => ({ label: m.label, color: MODEL_COLORS[m.key] }))} />
    </Figure>
  );
}

/* ================================================== farm layout + wakes */

export function FarmWakeFigure() {
  const [n, setN] = useState<"3" | "4" | "5">("4");
  const [rowD, setRowD] = useState(7);
  const [colD, setColD] = useState(4);
  const [stagger, setStagger] = useState(0);
  const [wd, setWd] = useState(0);
  const [ws, setWs] = useState(8);
  const [model, setModel] = useState<WakeModelKey>("NOJ");
  const D = V80.diameterM;

  const layout = useMemo(
    () => generateGrid({ rows: Number(n), cols: Number(n), rowSpacingD: rowD, colSpacingD: colD, rotationDeg: 0, staggerD: stagger }, D),
    [n, rowD, colD, stagger, D]
  );
  const farm = useMemo(() => solveFarm(layout, V80, model, ws, wd), [layout, model, ws, wd]);
  const freeKw = interpCurve(V80.powerKw, ws);
  const totKw = farm.reduce((a, t) => a + t.powerKw, 0);
  const loss = freeKw > 0 ? (1 - totKw / (freeKw * farm.length)) * 100 : 0;
  const worst = farm.reduce((b, t) => (t.powerKw < b.powerKw ? t : b), farm[0]);

  // square world window around the layout
  const ext = Math.max(...layout.map((p) => Math.max(Math.abs(p.x), Math.abs(p.y)))) + 3 * D;
  const S = 400;
  const mapX = 20;
  const mapY = 10;
  const wx = linear(-ext, ext, mapX, mapX + S);
  const wy = linear(ext, -ext, mapY, mapY + S);
  const res = 110;
  const field = useMemo(() => {
    const out = new Float32Array(res * res);
    for (let j = 0; j < res; j++) {
      const py = ext - ((j + 0.5) / res) * 2 * ext;
      for (let i = 0; i < res; i++) {
        const px = -ext + ((i + 0.5) / res) * 2 * ext;
        out[j * res + i] = ratioT(fieldSpeed(px, py, farm, D, model, ws, wd) / ws);
      }
    }
    return out;
  }, [farm, ext, D, model, ws, wd]);

  const byDir = useMemo(() => {
    const out: { wd: number; loss: number }[] = [];
    for (let d = 0; d < 360; d += 3) {
      const f = solveFarm(layout, V80, model, ws, d);
      const tot = f.reduce((a, t) => a + t.powerKw, 0);
      out.push({ wd: d, loss: freeKw > 0 ? (1 - tot / (freeKw * f.length)) * 100 : 0 });
    }
    out.push({ wd: 360, loss: out[0].loss });
    return out;
  }, [layout, model, ws, freeKw]);
  const lossMax = Math.max(10, Math.ceil(Math.max(...byDir.map((b) => b.loss)) / 10) * 10);

  const [ux, uy] = downwind(wd);
  const ac = { x: mapX + S + 110, y: mapY + 70 };

  return (
    <Figure
      title="Fig. — A V80 farm, its wakes, and the loss rose"
      controls={
        <>
          <Segmented
            label="Grid"
            value={n}
            onChange={setN}
            options={[
              { value: "3", label: "3×3" },
              { value: "4", label: "4×4" },
              { value: "5", label: "5×5" },
            ]}
          />
          <Range label="Row spacing" value={rowD} min={3} max={12} step={0.5} digits={1} unit=" D" onChange={setRowD} />
          <Range label="Column spacing" value={colD} min={2} max={10} step={0.5} digits={1} unit=" D" onChange={setColD} />
          <Range label="Row stagger" value={stagger} min={0} max={5} step={0.5} digits={1} unit=" D" onChange={setStagger} />
          <Range label="Wind from" value={wd} min={0} max={357} step={3} unit="°" onChange={setWd} />
          <Range label="Wind speed" value={ws} min={4} max={16} step={0.5} digits={1} unit=" m/s" onChange={setWs} />
          <Segmented label="Wake model" value={model} onChange={setModel} options={WAKE_MODELS.map((m) => ({ value: m.key, label: m.key === "NOJ" ? "Jensen" : m.key === "IEA37" ? "IEA37" : "Bastankhah" }))} />
        </>
      }
      stats={
        <>
          <Stat label="Farm output" value={fmt(totKw / 1000, 1)} unit=" MW" hint={`of ${fmt((freeKw * farm.length) / 1000, 1)} MW unwaked`} />
          <Stat label="Wake loss (this wind)" value={fmt(loss, 1)} unit="%" />
          <Stat label="Worst turbine" value={fmt(freeKw ? (worst.powerKw / freeKw) * 100 : 0, 0)} unit="% of free" />
          <Stat label="Direction-avg loss" value={fmt(byDir.slice(0, -1).reduce((a, b) => a + b.loss, 0) / (byDir.length - 1), 1)} unit="%" hint="uniform wind rose" />
        </>
      }
      caption="Layout from the app's own generateGrid() (rows along y, columns along x, stagger shifts alternate rows); wakes from the models above, superposed root-sum-square and cascaded turbine by turbine as PyWake does. Each label is that turbine's output as % of an unwaked V80. The lower chart spins the wind through 360°: spikes are directions where turbines line up behind each other — the 'streets' a stagger or rotation breaks up. A real AEP weights these by the site's wind rose and all wind speeds; this is one speed only."
    >
      <svg viewBox={`0 0 640 ${S + 24}`} style={figureMin(640)} className="block h-auto w-full max-sm:min-w-(--figure-min)" role="img" aria-label="Plan view of a wind farm with wake heatmap">
        <ArrowDefs id="fw-arrow" color={C.ink} />
        <Heatmap x={mapX} y={mapY} width={S} height={S} nx={res} ny={res} values={field} />
        <rect x={mapX} y={mapY} width={S} height={S} fill="none" stroke={C.axis} />
        {farm.map((t, i) => {
          const pct = freeKw ? (t.powerKw / freeKw) * 100 : 0;
          return (
            <g key={i}>
              <circle cx={wx(t.x)} cy={wy(t.y)} r={5} fill={C.ink} stroke={C.surface} strokeWidth={2} />
              <text x={wx(t.x)} y={wy(t.y) - 9} textAnchor="middle" fontSize={9.5} fill={C.ink} className="font-mono" stroke={C.surface} strokeWidth={3} paintOrder="stroke">
                {fmt(pct, 0)}
              </text>
            </g>
          );
        })}
        {/* wind direction dial */}
        <circle cx={ac.x} cy={ac.y} r={48} fill="none" stroke={C.grid} />
        {["N", "E", "S", "W"].map((d, i) => (
          <text key={d} x={ac.x + 60 * Math.round(Math.sin((i * Math.PI) / 2))} y={ac.y - 60 * Math.round(Math.cos((i * Math.PI) / 2)) + 4} textAnchor="middle" fontSize={11} fontWeight={600} fill={C.ink}>
            {d}
          </text>
        ))}
        <path
          d={`M${Math.round((ac.x - ux * 44) * 100) / 100},${Math.round((ac.y + uy * 44) * 100) / 100} L${Math.round((ac.x + ux * 40) * 100) / 100},${Math.round((ac.y - uy * 40) * 100) / 100}`}
          stroke={C.ink}
          strokeWidth={2}
          markerEnd="url(#fw-arrow)"
        />
        <text x={ac.x} y={ac.y + 76} textAnchor="middle" fontSize={10.5} fill={C.muted}>
          wind from {wd}°
        </text>
        <line x1={wx(-ext + 3 * D)} x2={wx(-ext + 8 * D)} y1={mapY + S - 12} y2={mapY + S - 12} stroke={C.ink} strokeWidth={2} />
        <text x={wx(-ext + 5.5 * D)} y={mapY + S - 17} textAnchor="middle" fontSize={10} fill={C.ink} stroke={C.surface} strokeWidth={3} paintOrder="stroke">
          5 D = {5 * D} m
        </text>
        <ColorBar x={mapX + S + 40} y={mapY + 190} width={150} labels={["0.4U", "0.7U", "U"]} title="effective wind speed" />
        <text x={mapX + S + 40} y={mapY + 250} fontSize={10.5} fill={C.muted}>
          ● label = % of unwaked
        </text>
        <text x={mapX + S + 40} y={mapY + 265} fontSize={10.5} fill={C.muted}>
          V80 output
        </text>
      </svg>
      <Plot
        ariaLabel="Farm wake loss versus wind direction"
        height={180}
        xDomain={[0, 360]}
        yDomain={[0, lossMax]}
        xTicks={[0, 45, 90, 135, 180, 225, 270, 315, 360]}
        xFmt={(v) => ({ 0: "N", 90: "E", 180: "S", 270: "W", 360: "N" } as Record<number, string>)[v] ?? `${v}°`}
        yFmt={(v) => `${v}%`}
        xLabel="wind direction (from)"
        yLabel={`farm wake loss at ${fmt(ws, 1)} m/s`}
        hover={(d) => {
          const b = byDir.reduce((p, q) => (Math.abs(q.wd - d) < Math.abs(p.wd - d) ? q : p), byDir[0]);
          return { x: b.wd, title: `Wind from ${b.wd}°`, rows: [{ label: "Wake loss", value: `${fmt(b.loss, 1)}%`, color: C.blue, y: b.loss }] };
        }}
      >
        {({ x, y, ih }) => {
          const pts = byDir.map((b) => [x(b.wd), y(b.loss)] as [number, number]);
          const cur = byDir.reduce((p, q) => (Math.abs(q.wd - wd) < Math.abs(p.wd - wd) ? q : p), byDir[0]);
          return (
            <>
              <path d={`${path(pts)}L${x(360)},${ih}L${x(0)},${ih}Z`} fill={C.blue} opacity={0.1} />
              <path d={path(pts)} stroke={C.blue} strokeWidth={2} fill="none" />
              <line x1={x(wd)} x2={x(wd)} y1={0} y2={ih} stroke={C.ink} strokeDasharray="3 3" opacity={0.5} />
              <circle cx={x(cur.wd)} cy={y(cur.loss)} r={5} fill={C.blue} stroke={C.surface} strokeWidth={2} />
            </>
          );
        }}
      </Plot>
    </Figure>
  );
}

/* ============================================== 3D: slices + raymarch */

const D3 = V80.diameterM;
const H3 = V80.hubHeightM;
const ZMAX = H3 + 1.6 * D3;
const ALPHA = 0.14;
const def3 = (ct: number, xm: number, ym: number, zm: number) => wakeDeficit("Bastankhah", ct, D3, xm, Math.hypot(ym, zm - H3));

const SX = 160;
const SZ = 60;
const CS = 70;

function sideField(ct: number): Float32Array {
  const norm = def3(ct, 2 * D3, 0, H3) || 1;
  const out = new Float32Array(SX * SZ);
  for (let j = 0; j < SZ; j++) {
    const z = ZMAX - ((j + 0.5) / SZ) * ZMAX;
    for (let i = 0; i < SX; i++) out[j * SX + i] = def3(ct, (-1 + ((i + 0.5) / SX) * 11) * D3, 0, z) / norm;
  }
  return out;
}

function crossField(ct: number, sec: number): Float32Array {
  const norm = def3(ct, 2 * D3, 0, H3) || 1;
  const out = new Float32Array(CS * CS);
  for (let j = 0; j < CS; j++) {
    const z = ZMAX - ((j + 0.5) / CS) * ZMAX;
    for (let i = 0; i < CS; i++) out[j * CS + i] = def3(ct, sec * D3, -ZMAX / 2 + ((i + 0.5) / CS) * ZMAX, z) / norm;
  }
  return out;
}

export function Wake3DFigure() {
  const [sec, setSec] = useState(5);
  const [ws, setWs] = useState(8);
  const D = D3;
  const H = H3;
  const ct = interpCurve(V80.ct, ws);

  const sx = SX;
  const sz = SZ;
  const cs = CS;
  const side = useMemo(() => sideField(ct), [ct]);
  const cross = useMemo(() => crossField(ct, sec), [ct, sec]);

  const W = 640;
  const sideW = 360;
  const VEX = 2.5; // vertical exaggeration of the side slice
  const sideH = (sideW * ZMAX * VEX) / (11 * D);
  const top = 22;
  const X = linear(-1, 10, 20, 20 + sideW);
  const Z = linear(0, ZMAX, top + sideH, top);
  const crossX = 410;
  const crossS = sideH;
  const CY = linear(-ZMAX / 2, ZMAX / 2, crossX, crossX + crossS);

  return (
    <Figure
      title="Fig. — Slicing the wake volume (Bastankhah, V80)"
      controls={
        <>
          <Range label="Section plane at" value={sec} min={1} max={10} step={0.5} digits={1} unit=" D" onChange={setSec} />
          <Range label="Wind speed" value={ws} min={4} max={20} step={0.5} digits={1} unit=" m/s" onChange={setWs} />
        </>
      }
      stats={
        <>
          <Stat label="Ct" value={fmt(ct, 2)} />
          <Stat label="Deficit at section (hub)" value={fmt(def3(ct, sec * D, 0, H) * 100, 0)} unit="%" />
          <Stat label="Wake width (±2σ)" value={fmt(4 * (0.0324555 * sec + 0.2 * Math.sqrt((0.5 * (1 + Math.sqrt(1 - ct))) / Math.sqrt(1 - ct))), 1)} unit=" D" />
        </>
      }
      caption="Left: a vertical slice along the wake centreline (side view, wind from the left, with the sheared inflow profile). Right: the crosswind section plane at the chosen distance — the 'section planes' of the 3D wake view are exactly these slices. Colour is wake deficit with that view's WAKE_RAMP (dark = strongest deficit). The raymarcher builds the volumetric haze by stepping each screen ray through a 3D grid of these values and accumulating opacity where the deficit is large."
    >
      <svg viewBox={`0 0 ${W} ${top + sideH + 80}`} style={figureMin(W)} className="block h-auto w-full max-sm:min-w-(--figure-min)" role="img" aria-label="Side and cross-section slices through a turbine wake">
        <ArrowDefs id="w3-arrow" color={C.ink} />
        <Heatmap x={20} y={top} width={sideW} height={sideH} nx={sx} ny={sz} values={side} ramp={WAKE_RAMP} />
        <line x1={20} x2={20 + sideW} y1={Z(0)} y2={Z(0)} stroke={C.ink} strokeWidth={1.5} />
        {/* tower + rotor */}
        <line x1={X(0)} x2={X(0)} y1={Z(0)} y2={Z(H)} stroke={C.ink} strokeWidth={2} />
        <line x1={X(0)} x2={X(0)} y1={Z(H - D / 2)} y2={Z(H + D / 2)} stroke={C.ink} strokeWidth={3.5} strokeLinecap="round" />
        {/* sheared inflow arrows */}
        {[0.2, 0.4, 0.6, 0.8, 1].map((q) => {
          const z = q * ZMAX * 0.95;
          const len = 26 * Math.pow(z / H, ALPHA);
          return <path key={q} d={`M${X(-1) + 2},${Z(z)} l${Math.round(len * 10) / 10},0`} stroke={C.ink} strokeWidth={1.2} markerEnd="url(#w3-arrow)" />;
        })}
        <line x1={X(sec)} x2={X(sec)} y1={top} y2={Z(0)} stroke={C.sun} strokeWidth={2} />
        <text x={X(sec)} y={top - 6} textAnchor="middle" fontSize={10.5} fill={C.ink}>
          section {fmt(sec, 1)}D
        </text>
        {[0, 2, 4, 6, 8, 10].map((d) => (
          <text key={d} x={X(d)} y={Z(0) + 14} textAnchor="middle" fontSize={10} fill={C.muted} className="font-mono">
            {d}
          </text>
        ))}
        <text x={X(10)} y={Z(0) + 28} textAnchor="end" fontSize={10} fill={C.muted}>
          distance downwind (D) · height ×{VEX}
        </text>
        <Heatmap x={crossX} y={top} width={crossS} height={crossS} nx={cs} ny={cs} values={cross} ramp={WAKE_RAMP} />
        <rect x={crossX} y={top} width={crossS} height={crossS} fill="none" stroke={C.sun} strokeWidth={2} />
        <circle cx={CY(0)} cy={Z(H)} r={Math.round((crossS * D) / ZMAX / 2)} fill="none" stroke={C.ink} strokeDasharray="3 3" />
        <line x1={crossX} x2={crossX + crossS} y1={Z(0)} y2={Z(0)} stroke={C.ink} strokeWidth={1.5} />
        <text x={crossX + crossS / 2} y={Z(0) + 14} textAnchor="middle" fontSize={10} fill={C.muted}>
          section, looking downwind (true scale)
        </text>
        <ColorBar x={20} y={Z(0) + 50} width={150} ramp={WAKE_RAMP} labels={["0", "", "max"]} title="wake deficit" />
      </svg>
      <RaymarchSketch />
    </Figure>
  );
}

/** Schematic of raymarching: a camera ray stepping through a voxel grid,
 * accumulating opacity front-to-back. */
function RaymarchSketch() {
  const cols = 12;
  const rowsN = 5;
  const cell = 22;
  const gx = 170;
  const gy = 12;
  // toy deficit field: a blob centred in the grid
  const val = (i: number, j: number) => Math.exp(-(((i - 6.5) / 3) ** 2) - (((j - 2) / 1.3) ** 2));
  const samples = Array.from({ length: 10 }, (_, s) => {
    const t = (s + 0.5) / 10;
    const x = gx - 10 + t * (cols * cell + 20);
    const y = gy + 10 + t * (rowsN * cell - 20);
    const i = Math.floor((x - gx) / cell);
    const j = Math.floor((y - gy) / cell);
    const v = i >= 0 && i < cols && j >= 0 && j < rowsN ? val(i, j) : 0;
    return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, v };
  });
  let trans = 1;
  const acc = samples.map((s) => {
    const a = 0.35 * s.v;
    trans *= 1 - a;
    return 1 - trans;
  });
  return (
    <Illustration title="How the volume is drawn: raymarching">
      <svg viewBox="0 0 640 150" style={figureMin(640)} className="block h-auto w-full max-sm:min-w-(--figure-min)" role="img" aria-label="Raymarching schematic">
        <ArrowDefs id="rm-arrow" color={C.sun} />
        {Array.from({ length: rowsN }, (_, j) =>
          Array.from({ length: cols }, (_, i) => (
            <rect key={`${i}-${j}`} x={gx + i * cell} y={gy + j * cell} width={cell - 1} height={cell - 1} fill={WAKE_RAMP[Math.min(4, Math.round(val(i, j) * 4))]} />
          ))
        )}
        <g transform="translate(40,10)">
          <rect x={0} y={0} width={34} height={22} rx={3} fill={C.ink} />
          <circle cx={40} cy={11} r={7} fill={C.ink} />
          <text x={20} y={40} textAnchor="middle" fontSize={10.5} fill={C.muted}>
            camera
          </text>
        </g>
        <path d={`M88,21 L${gx + cols * cell + 26},${gy + rowsN * cell + 2}`} stroke={C.sun} strokeWidth={1.5} markerEnd="url(#rm-arrow)" />
        {samples.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r={4} fill={C.sun} stroke={C.surface} strokeWidth={1.5} />
        ))}
        <g transform="translate(470,20)">
          <text x={0} y={0} fontSize={10.5} fill={C.muted}>
            accumulated opacity per step
          </text>
          {acc.map((a, i) => (
            <rect key={i} x={i * 15} y={80 - Math.round(a * 70)} width={12} height={Math.max(1, Math.round(a * 70))} rx={2} fill={C.blue} />
          ))}
          <line x1={0} x2={150} y1={80} y2={80} stroke={C.axis} />
        </g>
      </svg>
      <Legend items={[{ label: "Sample points along one screen ray", color: C.sun, kind: "dot" }, { label: "Opacity after each sample", color: C.blue, kind: "bar" }]} />
    </Illustration>
  );
}
