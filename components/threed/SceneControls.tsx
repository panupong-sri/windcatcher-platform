"use client";

import { useState } from "react";
import { Box, ChevronDown, Layers, Loader2, Pause, Play, Rows3, Waves, Wind } from "lucide-react";
import { cn } from "@/lib/utils";
import { WAKE_RAMP } from "@/lib/colorRamp";
import type { WakeDisplay } from "./Scene";
import type { ViewPreset } from "./CameraRig";

const DISPLAY_OPTIONS: { key: keyof WakeDisplay; label: string; icon: typeof Box; hint: string }[] = [
  { key: "volume", label: "3D volume", icon: Box, hint: "Raymarched wake plumes" },
  { key: "streaks", label: "Flow streaks", icon: Waves, hint: "Tracers slow down in wakes" },
  { key: "hubPlane", label: "Hub plane", icon: Layers, hint: "Horizontal cut at hub height" },
  { key: "windSection", label: "Wind section", icon: Rows3, hint: "Vertical cut along the wind through the selected turbine" },
];

const VIEW_OPTIONS: { key: ViewPreset; label: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "top", label: "Top" },
  { key: "side", label: "Side" },
  { key: "downstream", label: "Downstream" },
];

function Chip({ active, onClick, children, title }: { active: boolean; onClick: () => void; children: React.ReactNode; title?: string }) {
  return (
    <button
      type="button"
      title={title}
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "flex items-center justify-center gap-1.5 border px-2 py-1.5 text-[11px] transition-colors",
        active ? "border-wind-500 bg-wind-50 text-wind-700" : "border-paper-200 bg-white/60 text-ink-600 hover:text-ink-900"
      )}
    >
      {children}
    </button>
  );
}

function SliderRow({
  label,
  value,
  display,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="grid grid-cols-[4.5rem_1fr_4rem] items-center gap-2 text-xs text-ink-600">
      {label}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1 w-full cursor-pointer accent-wind-700"
      />
      <span className="text-right font-mono text-[11px] text-ink-900 tabular-nums">{display}</span>
    </label>
  );
}

/** Small compass dial: arrow points where the wind blows *to*, N up. */
function DirectionDial({ wd }: { wd: number }) {
  return (
    <svg viewBox="-20 -20 40 40" className="h-9 w-9 shrink-0" aria-hidden>
      <circle r="17" fill="white" stroke="#d8e1ec" />
      <text y="-10" textAnchor="middle" fontSize="6" fill="#3c4859" fontFamily="monospace">
        N
      </text>
      <g transform={`rotate(${wd + 180})`}>
        <line y1="9" y2="-8" stroke="#0e6e66" strokeWidth="2" strokeLinecap="round" />
        <path d="M0 -12 L-4 -5 L4 -5 Z" fill="#0e6e66" />
      </g>
    </svg>
  );
}

export function SceneControls({
  ws,
  onWsChange,
  wd,
  onWdChange,
  display,
  onToggleDisplay,
  threshold,
  onThresholdChange,
  density,
  onDensityChange,
  spinning,
  onToggleSpinning,
  onViewPreset,
  loading,
  error,
  legendMinWs,
  farm,
  selected,
}: {
  ws: number;
  onWsChange: (v: number) => void;
  wd: number;
  onWdChange: (v: number) => void;
  display: WakeDisplay;
  onToggleDisplay: (key: keyof WakeDisplay) => void;
  threshold: number;
  onThresholdChange: (v: number) => void;
  density: number;
  onDensityChange: (v: number) => void;
  spinning: boolean;
  onToggleSpinning: () => void;
  onViewPreset: (p: ViewPreset) => void;
  loading: boolean;
  error: string | null;
  /** Effective speed at the darkest legend color, or null before the first volume arrives. */
  legendMinWs: number | null;
  farm: { powerMw: number; freeMw: number; wakeLossPct: number; count: number } | null;
  selected: { id: number; wsMs: number; powerKw: number | null; deficitPct: number } | null;
}) {
  const [collapsed, setCollapsed] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 639px)").matches);

  return (
    <div className="pointer-events-none absolute inset-3 z-10 flex flex-col justify-between gap-3 sm:inset-4">
      <div className="flex items-start justify-between gap-3">
        {/* Console */}
        <div className="pointer-events-auto w-full max-w-[19rem] border border-paper-200 bg-white/92 shadow-draft backdrop-blur">
          <button
            type="button"
            aria-expanded={!collapsed}
            onClick={() => setCollapsed((c) => !c)}
            className="flex w-full items-center justify-between px-3 py-2 font-mono text-[11px] font-medium tracking-wide text-wind-700 uppercase"
          >
            <span className="flex items-center gap-1.5">
              <Wind className="h-3.5 w-3.5" /> Wind console
              {loading && <Loader2 className="h-3 w-3 animate-spin text-ink-600" aria-label="Computing wake field" />}
            </span>
            <ChevronDown className={cn("h-3.5 w-3.5 text-ink-600 transition-transform", collapsed && "-rotate-90")} />
          </button>

          {!collapsed && (
            <div className="flex max-h-[min(26rem,52vh)] flex-col gap-3 overflow-y-auto border-t border-paper-200 px-3 pt-2.5 pb-3 sm:max-h-none">
              <div className="flex flex-col gap-2">
                <SliderRow label="Speed" value={ws} display={`${ws.toFixed(1)} m/s`} min={3} max={25} step={0.5} onChange={onWsChange} />
                <SliderRow label="Direction" value={wd} display={`${wd}°`} min={0} max={355} step={5} onChange={onWdChange} />
              </div>
              <div className="flex items-center gap-2 text-[10px] text-ink-600">
                <DirectionDial wd={wd} />
                <span>
                  Wind from <span className="font-mono text-ink-900">{wd}°</span>
                  {" — nacelles yaw into it; blade speed follows each rotor's effective wind."}
                </span>
              </div>

              <div className="border-t border-paper-200 pt-2.5">
                <div className="mb-1.5 font-mono text-[10px] tracking-wide text-ink-600 uppercase">Wake display</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {DISPLAY_OPTIONS.map(({ key, label, icon: Icon, hint }) => (
                    <Chip key={key} active={display[key]} onClick={() => onToggleDisplay(key)} title={hint}>
                      <Icon className="h-3 w-3" />
                      {label}
                    </Chip>
                  ))}
                </div>
              </div>

              {display.volume && (
                <div className="flex flex-col gap-2">
                  <SliderRow
                    label="Threshold"
                    value={threshold}
                    display={`${Math.round(threshold * 100)}% def.`}
                    min={0.01}
                    max={0.3}
                    step={0.01}
                    onChange={onThresholdChange}
                  />
                  <SliderRow label="Opacity" value={density} display={`${density.toFixed(1)}×`} min={0.2} max={3} step={0.1} onChange={onDensityChange} />
                </div>
              )}

              <div className="flex items-center gap-1.5 border-t border-paper-200 pt-2.5">
                <Chip active={spinning} onClick={onToggleSpinning} title="Rotor animation">
                  {spinning ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                  {spinning ? "Spin" : "Paused"}
                </Chip>
                <div className="ml-auto flex">
                  {VIEW_OPTIONS.map(({ key, label }) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onViewPreset(key)}
                      className="-ml-px border border-paper-200 bg-white/60 px-1.5 py-1.5 text-[10px] text-ink-600 first:ml-0 hover:border-wind-500 hover:text-wind-700"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              {error && <p className="text-[11px] text-negative">{error}</p>}
            </div>
          )}
        </div>

        {/* Readout */}
        {farm && (
          <div className="pointer-events-auto hidden w-56 border border-paper-200 bg-white/92 p-3 shadow-draft backdrop-blur md:block">
            <div className="mb-2 font-mono text-[10px] tracking-wide text-ink-600 uppercase">At this wind</div>
            <div className="flex items-baseline justify-between">
              <span className="text-xs text-ink-600">Farm output</span>
              <span className="font-mono text-sm text-ink-900 tabular-nums">{farm.powerMw.toFixed(1)} MW</span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-xs text-ink-600">Without wakes</span>
              <span className="font-mono text-xs text-ink-600 tabular-nums">{farm.freeMw.toFixed(1)} MW</span>
            </div>
            <div className="mt-1.5 h-1.5 w-full bg-paper-100">
              <div className="h-full bg-wind-500" style={{ width: `${Math.max(0, 100 - farm.wakeLossPct)}%` }} />
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-xs text-ink-600">Wake loss</span>
              <span className="font-mono text-sm text-negative tabular-nums">{farm.wakeLossPct.toFixed(1)}%</span>
            </div>
            {selected && (
              <div className="mt-2.5 border-t border-paper-200 pt-2">
                <div className="mb-1 font-mono text-[10px] tracking-wide text-wind-700 uppercase">Turbine T{selected.id}</div>
                <div className="flex justify-between text-xs text-ink-600">
                  Effective wind <span className="font-mono text-ink-900 tabular-nums">{selected.wsMs.toFixed(2)} m/s</span>
                </div>
                <div className="flex justify-between text-xs text-ink-600">
                  Speed deficit <span className="font-mono text-ink-900 tabular-nums">{selected.deficitPct.toFixed(1)}%</span>
                </div>
                {selected.powerKw !== null && (
                  <div className="flex justify-between text-xs text-ink-600">
                    Power <span className="font-mono text-ink-900 tabular-nums">{Math.round(selected.powerKw).toLocaleString()} kW</span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex items-end justify-between gap-3">
        {legendMinWs !== null && (display.volume || display.hubPlane || display.windSection || display.streaks) ? (
          <div className="pointer-events-auto border border-paper-200 bg-white/92 px-3 py-2 shadow-draft backdrop-blur">
            <div className="mb-1 font-mono text-[10px] tracking-wide text-ink-600 uppercase">Effective wind speed (m/s)</div>
            <div className="h-2 w-48" style={{ background: `linear-gradient(to right, ${WAKE_RAMP.join(", ")})` }} />
            <div className="mt-0.5 flex w-48 justify-between font-mono text-[10px] text-ink-900 tabular-nums">
              <span>{ws.toFixed(1)}</span>
              <span>{((ws + legendMinWs) / 2).toFixed(1)}</span>
              <span>≤{legendMinWs.toFixed(1)}</span>
            </div>
          </div>
        ) : (
          <span />
        )}
        <p className="pointer-events-none hidden text-right font-mono text-[10px] text-ink-600/80 sm:block">
          <span className="pointer-coarse:hidden">Drag to orbit · right-drag to pan · click, then scroll to zoom · click a turbine</span>
          <span className="hidden pointer-coarse:inline">Swipe sideways to turn · pinch to zoom · tap a turbine</span>
        </p>
      </div>
    </div>
  );
}
