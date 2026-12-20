"use client";

import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { previewCustomTurbine, ApiClientError } from "@/lib/apiClient";
import { listCustomTurbines, saveCustomTurbine, deleteCustomTurbine, StorageError } from "@/lib/localTurbines";
import type { TurbineSelection, TurbineSpec, TurbineCurve, CustomTurbineProfile } from "@/lib/types";

const PARAM_FIELDS: { key: keyof ParamState; label: string; placeholder: string; step: string }[] = [
  { key: "ratedKw", label: "Rated power (kW)", placeholder: "3000", step: "10" },
  { key: "rotorDiameterM", label: "Rotor diameter (m)", placeholder: "120", step: "1" },
  { key: "hubHeightM", label: "Hub height (m)", placeholder: "100", step: "1" },
  { key: "cutInMs", label: "Cut-in speed (m/s)", placeholder: "3", step: "0.1" },
  { key: "cutOutMs", label: "Cut-out speed (m/s)", placeholder: "25", step: "0.1" },
];

type ParamState = { ratedKw: string; rotorDiameterM: string; hubHeightM: string; cutInMs: string; cutOutMs: string };

const DEFAULT_PARAMS: ParamState = {
  ratedKw: "3000",
  rotorDiameterM: "120",
  hubHeightM: "100",
  cutInMs: "3",
  cutOutMs: "25",
};

export function CustomTurbinePanel({
  selectedName,
  onSelect,
}: {
  selectedName: string | null;
  onSelect: (selection: TurbineSelection, label: string, spec: TurbineSpec, curve: TurbineCurve) => void;
}) {
  const [mode, setMode] = useState<"parametric" | "table">("parametric");
  const [name, setName] = useState("My turbine");
  const [params, setParams] = useState<ParamState>(DEFAULT_PARAMS);
  const [tableText, setTableText] = useState("3,0\n5,300\n8,1200\n12,3000\n20,3000\n25,3000");
  const [tableRotorD, setTableRotorD] = useState("120");
  const [tableHubH, setTableHubH] = useState("100");
  const [saved, setSaved] = useState<CustomTurbineProfile[]>([]);
  const [status, setStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  function reload() {
    listCustomTurbines()
      .then(setSaved)
      .catch(() => setSaved([]));
  }
  useEffect(reload, []);

  function buildSelection(): TurbineSelection | null {
    if (mode === "parametric") {
      const nums = Object.fromEntries(
        Object.entries(params).map(([k, v]) => [k, parseFloat(v)])
      ) as unknown as { ratedKw: number; rotorDiameterM: number; hubHeightM: number; cutInMs: number; cutOutMs: number };
      if (Object.values(nums).some((v) => Number.isNaN(v))) return null;
      return { kind: "customParametric", name, params: nums };
    }
    const rows = tableText
      .trim()
      .split("\n")
      .map((line) => line.split(",").map((s) => parseFloat(s.trim())))
      .filter((r) => r.length >= 2 && r.every((v) => !Number.isNaN(v)));
    if (rows.length < 2) return null;
    const rotorDiameterM = parseFloat(tableRotorD);
    const hubHeightM = parseFloat(tableHubH);
    if (Number.isNaN(rotorDiameterM) || Number.isNaN(hubHeightM)) return null;
    return {
      kind: "customTable",
      name,
      params: {
        rotorDiameterM,
        hubHeightM,
        ws: rows.map((r) => r[0]),
        powerKw: rows.map((r) => r[1]),
        ct: rows.every((r) => r.length >= 3) ? rows.map((r) => r[2]) : undefined,
      },
    };
  }

  async function handlePreviewAndUse() {
    const selection = buildSelection();
    if (!selection) {
      setStatus({ kind: "error", text: "Fill in all fields with valid numbers." });
      return;
    }
    setBusy(true);
    setStatus(null);
    try {
      const { spec, curve } = await previewCustomTurbine(selection);
      onSelect(selection, name, spec, curve);
      setStatus({ kind: "ok", text: "Applied — see spec & power curve below." });
    } catch (e) {
      setStatus({ kind: "error", text: e instanceof ApiClientError ? e.message : "Could not build turbine." });
    } finally {
      setBusy(false);
    }
  }

  async function handleSave() {
    const selection = buildSelection();
    if (!selection) {
      setStatus({ kind: "error", text: "Fill in all fields with valid numbers." });
      return;
    }
    setBusy(true);
    try {
      await saveCustomTurbine(name, selection);
      setStatus({ kind: "ok", text: `Saved "${name}" in this browser.` });
      reload();
    } catch (e) {
      setStatus({ kind: "error", text: e instanceof StorageError ? e.message : "Save failed." });
    } finally {
      setBusy(false);
    }
  }

  async function handleUseSaved(entry: CustomTurbineProfile) {
    setBusy(true);
    setStatus(null);
    try {
      const { spec, curve } = await previewCustomTurbine(entry.spec);
      onSelect(entry.spec, entry.name, spec, curve);
    } catch (e) {
      setStatus({ kind: "error", text: e instanceof ApiClientError ? e.message : "Could not load saved turbine." });
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: number) {
    setSaved((prev) => prev.filter((s) => s.id !== id));
    try {
      await deleteCustomTurbine(id);
    } catch {
      // best-effort
    }
  }

  return (
    <div className="space-y-4">
      {saved.length > 0 && (
        <div className="space-y-1.5">
          <Label className="text-xs">Saved custom turbines</Label>
          {saved.map((entry) => (
            <div key={entry.id} className="flex items-center gap-2 border border-paper-200 p-2">
              <button
                type="button"
                onClick={() => handleUseSaved(entry)}
                className={cn("flex-1 truncate text-left text-xs", selectedName === entry.name && "font-medium text-wind-700")}
              >
                {entry.name}
              </button>
              <button
                type="button"
                onClick={() => handleDelete(entry.id)}
                className="px-1 text-ink-400 hover:text-negative pointer-coarse:px-3"
                aria-label={`Delete ${entry.name}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-2.5 border-t border-paper-200 pt-3">
        <div>
          <Label className="mb-1 text-xs font-normal">Turbine name</Label>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="My turbine" />
        </div>

        <div className="flex gap-1.5">
          {(["parametric", "table"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={cn(
                "flex-1 border px-2 py-1 text-xs",
                mode === m ? "border-wind-500 bg-wind-50 text-wind-700" : "border-paper-200 text-ink-600"
              )}
            >
              {m === "parametric" ? "From headline specs" : "Paste ws/power table"}
            </button>
          ))}
        </div>

        {mode === "parametric" ? (
          <div className="grid grid-cols-2 gap-2.5">
            {PARAM_FIELDS.map((f) => (
              <div key={f.key}>
                <Label className="mb-1 text-xs font-normal">{f.label}</Label>
                <Input
                  type="number"
                  step={f.step}
                  placeholder={f.placeholder}
                  value={params[f.key]}
                  onChange={(e) => setParams((prev) => ({ ...prev, [f.key]: e.target.value }))}
                />
              </div>
            ))}
            <p className="col-span-full text-xs text-ink-500">The power curve is an estimate from the rotor and rated power. A table from the maker is more exact.</p>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <Label className="mb-1 text-xs font-normal">Rotor diameter (m)</Label>
                <Input type="number" value={tableRotorD} onChange={(e) => setTableRotorD(e.target.value)} />
              </div>
              <div>
                <Label className="mb-1 text-xs font-normal">Hub height (m)</Label>
                <Input type="number" value={tableHubH} onChange={(e) => setTableHubH(e.target.value)} />
              </div>
            </div>
            <div>
              <Label className="mb-1 text-xs font-normal">Power curve — one row per line: wind speed, power (kW)[, Ct]</Label>
              <textarea
                value={tableText}
                onChange={(e) => setTableText(e.target.value)}
                rows={6}
                className="w-full border border-paper-200 bg-card p-2 font-mono text-xs"
              />
              <p className="mt-0.5 text-xs text-ink-400">Ct is optional. Without it, the thrust of a similar turbine is used.</p>
            </div>
          </div>
        )}

        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={handlePreviewAndUse}>
            {busy ? "Building…" : "Preview & use"}
          </Button>
          <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={handleSave}>
            Save in this browser
          </Button>
        </div>
        {status && <p className={cn("text-xs", status.kind === "error" ? "text-negative" : "text-ink-500")}>{status.text}</p>}
      </div>
    </div>
  );
}
