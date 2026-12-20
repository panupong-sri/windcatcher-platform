"use client";

import { costFactor, DEFAULT_COSTS } from "@/lib/atlas/lcoe";
import { LAYERS, type Layer } from "@/lib/atlas/maps";
import { useMapStore } from "@/lib/atlas/store";
import { Choice, Field, Panel, Slider, TextButton } from "../ui";

/** What the map, the ranking and the table show. */
export function LayerControls() {
  const { layer, land, turbine, financed, set } = useMapStore();
  const energy = layer === "cf" || layer === "lcoe";
  return (
    <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
      <Field label="Show">
        <Choice label="Map layer" value={layer} onChange={(layer) => set({ layer })} options={(Object.keys(LAYERS) as Layer[]).map((value) => ({ value, label: LAYERS[value].name }))} />
      </Field>
      {layer !== "season" && (
        <Field label="Land in each map cell">
          <Choice
            label="Land in each map cell"
            value={land}
            onChange={(land) => set({ land })}
            options={[
              { value: "typical", label: "Typical" },
              { value: "top", label: "Windiest 10%" },
            ]}
          />
        </Field>
      )}
      {energy && (
        <Field label="Turbine, hub at 100 m">
          <Choice
            label="Turbine"
            value={turbine}
            onChange={(turbine) => set({ turbine })}
            options={[
              { value: "V80", label: "Vestas V80" },
              { value: "LOWWIND", label: "Low-wind 3.35 MW" },
            ]}
          />
        </Field>
      )}
      {layer === "lcoe" && (
        <Field label="Financing">
          <Choice
            label="Financing"
            value={financed ? "country" : "same"}
            onChange={(v) => set({ financed: v === "country" })}
            options={[
              { value: "same", label: "Same everywhere" },
              { value: "country", label: "By country" },
            ]}
          />
        </Field>
      )}
    </div>
  );
}

export function CostPanel() {
  const { costs, setCosts } = useMapStore();
  const now = costFactor(costs);
  const change = (to: number) => `${Math.abs((to / now - 1) * 100).toFixed(0)}%`;
  return (
    <Panel
      title="What it costs to build and run"
      hint="Starts from IRENA's 2024 averages for wind farms on land. Both turbines use the same cost per kW, though a low-wind turbine usually costs more. The discount rate is above inflation. Losses cover wakes, downtime and cables, and are our assumption."
      actions={<TextButton onClick={() => setCosts(DEFAULT_COSTS)}>Reset costs</TextButton>}
      insight={`Cutting the build cost by 10% lowers LCOE by ${change(costFactor({ ...costs, capex: costs.capex * 0.9 }))}. One more point on the discount rate raises it by ${change(costFactor(costs, 1))}. These change every place by the same share.`}
    >
      <div className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-5">
        <Slider label="Build cost" value={costs.capex} display={`$${costs.capex.toLocaleString("en-US")}/kW`} min={601} max={3001} step={10} onChange={(capex) => setCosts({ capex })} />
        <Slider label="Running cost" value={costs.om} display={`$${costs.om}/kW a year`} min={15} max={100} onChange={(om) => setCosts({ om })} />
        <Slider label="Real discount rate" value={costs.rate} display={`${costs.rate}%`} min={1} max={12} step={0.5} onChange={(rate) => setCosts({ rate })} />
        <Slider label="Lifetime" value={costs.life} display={`${costs.life} years`} min={15} max={35} onChange={(life) => setCosts({ life })} />
        <Slider label="Losses" value={costs.losses} display={`${costs.losses}%`} min={5} max={30} onChange={(losses) => setCosts({ losses })} />
      </div>
    </Panel>
  );
}
