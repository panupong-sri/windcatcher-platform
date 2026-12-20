"use client";

import { useEffect, useState } from "react";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { listWakeModels } from "@/lib/apiClient";
import type { WakeModelInfo } from "@/lib/types";

/** The other models describe the air with constants of their own. */
export const usesTurbulence = (wakeModel: string) => wakeModel === "GCL";
export const TURBULENCE_HINT = "Only the Larsen model uses it.";

export function WakeModelSelect({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const [models, setModels] = useState<WakeModelInfo[]>([]);

  useEffect(() => {
    listWakeModels()
      .then(setModels)
      .catch(() => setModels([]));
  }, []);

  const selected = models.find((m) => m.id === value);

  return (
    <div>
      <Label className="mb-1 text-xs font-normal">Wake deficit model</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="w-full">
          <SelectValue placeholder="Choose a wake model" />
        </SelectTrigger>
        <SelectContent>
          {models.map((m) => (
            <SelectItem key={m.id} value={m.id}>
              {m.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {selected && <p className="mt-1 text-xs text-ink-500">{selected.description}</p>}
    </div>
  );
}
