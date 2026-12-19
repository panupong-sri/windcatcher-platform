"use client";

import { useEffect, useState } from "react";
import { Wind } from "lucide-react";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { cn } from "@/lib/utils";
import { listTurbinePresets, getTurbinePresetDetail, ApiClientError } from "@/lib/apiClient";
import { CustomTurbinePanel } from "./CustomTurbinePanel";
import type { TurbinePreset, TurbineSelection, TurbineSpec, TurbineCurve } from "@/lib/types";

export function TurbinePicker({
  selectedName,
  onSelect,
}: {
  selectedName: string | null;
  onSelect: (selection: TurbineSelection, label: string, spec: TurbineSpec, curve: TurbineCurve) => void;
}) {
  const [source, setSource] = useState<"preset" | "custom">("preset");
  const [presets, setPresets] = useState<TurbinePreset[]>([]);
  const [loading, setLoading] = useState(true);
  const [selecting, setSelecting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listTurbinePresets()
      .then(setPresets)
      .catch((e) => setError(e instanceof ApiClientError ? e.message : "Could not load turbine catalog."))
      .finally(() => setLoading(false));
  }, []);

  async function handlePick(name: string) {
    setSelecting(name);
    setError(null);
    try {
      const detail = await getTurbinePresetDetail(name);
      onSelect({ kind: "preset", name }, detail.label, detail.spec, detail.curve);
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "Could not load turbine specs.");
    } finally {
      setSelecting(null);
    }
  }

  return (
    <AnnotatedCard accent="wind" className="space-y-3">
      <AnnotationLabel className="flex items-center gap-1.5">
        <Wind className="h-3 w-3" />
        Turbine
      </AnnotationLabel>

      <div className="flex gap-1.5">
        {(["preset", "custom"] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSource(s)}
            className={cn(
              "flex-1 border px-2 py-1.5 text-xs",
              source === s ? "border-wind-500 bg-wind-50 text-wind-700" : "border-paper-200 text-ink-600"
            )}
          >
            {s === "preset" ? "PyWake catalog" : "Customize your own"}
          </button>
        ))}
      </div>

      {source === "preset" &&
        (loading ? (
          <div className="p-3 font-mono text-xs text-muted-foreground uppercase">Loading catalog…</div>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {presets.map((p) => (
              <button
                key={p.name}
                type="button"
                onClick={() => handlePick(p.name)}
                disabled={selecting !== null}
                className={cn(
                  "border p-2.5 text-left transition-colors",
                  selectedName === p.name ? "border-wind-500 bg-wind-50" : "border-paper-200 hover:bg-paper-50"
                )}
              >
                <div className="text-sm font-medium text-ink-900">{p.label}</div>
                <div className="mt-0.5 text-xs text-ink-600">{p.description}</div>
                <div className="mt-1.5 font-mono text-[11px] text-ink-500">
                  {p.spec.ratedKw.toLocaleString()} kW · Ø{p.spec.rotorDiameterM} m · hub {p.spec.hubHeightM} m
                </div>
                {selecting === p.name && <div className="mt-1 font-mono text-[10px] text-wind-700 uppercase">Loading…</div>}
              </button>
            ))}
          </div>
        ))}

      {source === "custom" && (
        <CustomTurbinePanel
          selectedName={selectedName}
          onSelect={(selection, label, spec, curve) => onSelect(selection, label, spec, curve)}
        />
      )}

      {error && <p className="text-xs text-negative">{error}</p>}
    </AnnotatedCard>
  );
}
