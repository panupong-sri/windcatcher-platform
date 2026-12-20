"use client";

import { MapPin, RotateCcw } from "lucide-react";
import { NumberField } from "@/components/farm/optimizer/fields";
import { Button } from "@/components/ui/button";
import { CIRCUIT_COLORS, type CablePlan } from "@/lib/cables";
import { useWindCatcherStore } from "@/lib/store";
import { cn } from "@/lib/utils";

const km = (v: number) => `${v.toFixed(v < 10 ? 2 : 1)} km`;
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** The cable route in numbers, and the choices behind it. */
export function CablePanel({ plan, placing, onPlace }: { plan: CablePlan; /** The next click on the map sets the grid point. */ placing: boolean; onPlace: () => void }) {
  const { cables, setCables, goal, turbineDetail } = useWindCatcherStore();
  const atSea = goal.depthM != null;
  const toShore = plan.exports > 0;
  const end = toShore ? "landing point" : "grid point";
  const coast = plan.gridFrom === "shore" ? "the nearest coast" : "shore";
  const longest = Math.max(...plan.circuits.map((c) => c.km));
  const ratedMw = (turbineDetail?.spec.ratedKw ?? 0) / 1000;
  const link =
    plan.gridFrom === null
      ? "No grid point yet, so the line to the grid costs nothing. Place it on the map or type its length."
      : `${toShore ? (plan.exports > 1 ? `${plan.exports} export cables run ${km(plan.gridKm)} to ${coast}` : `The export cable runs ${km(plan.gridKm)} to ${coast}`) : `The line to the grid is ${km(plan.gridKm)}`}${
          plan.gridFrom === "shore" ? ", on a map good to about 1 km." : plan.gridFrom === "typed" ? ", as you typed." : ", in a straight line."
        }`;
  return (
    <section aria-label="Cables and substation" className="space-y-4 border border-paper-200 bg-paper-50 p-4">
      <p role="status" className="text-sm text-ink-900">
        {`${km(plan.km)} of cable in ${plural(plan.circuits.length, "circuit")}. ${plan.circuits.length > 1 ? `The longest is ${km(longest)}. ` : ""}${link}`}
      </p>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-700">
        {plan.circuits.map((c, i) => (
          <li key={i} className="flex items-center gap-1.5">
            <span aria-hidden className="h-1 w-4" style={{ background: CIRCUIT_COLORS[i % CIRCUIT_COLORS.length] }} />
            {`${i + 1}: ${plural(c.turbines.length, "turbine")}, ${Number(c.mw.toFixed(1))} MW, ${km(c.km)}`}
          </li>
        ))}
      </ul>
      {atSea && (
        <div role="group" aria-label="Where the substation stands" className="flex flex-wrap gap-1.5">
          {[false, true].map((onShore) => (
            <button
              key={String(onShore)}
              type="button"
              aria-pressed={cables.onShore === onShore}
              onClick={() => cables.onShore !== onShore && setCables({ onShore, substation: null, grid: null })}
              className={cn("border px-3 py-1.5 text-xs", cables.onShore === onShore ? "border-wind-500 bg-wind-50 text-wind-700" : "border-paper-200 bg-card text-ink-600")}
            >
              {onShore ? "Substation on shore" : "Substation at sea"}
            </button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
        <NumberField
          label="Most power in one circuit (MW)"
          hint={ratedMw > cables.maxMw ? "One turbine is already more than this, so each gets its own cable." : `Our assumption: about 30 for 33 kV cables on land, 40 for 66 kV at sea.`}
          value={cables.maxMw}
          min={1}
          max={500}
          step={5}
          onChange={(maxMw) => setCables({ maxMw })}
        />
        <NumberField
          label={toShore ? "Distance from the substation to shore (km)" : "Line from the substation to the grid (km)"}
          hint="Type the length if you know the real route."
          value={Number(plan.gridKm.toFixed(1))}
          min={0}
          max={500}
          onChange={(v) => setCables({ grid: { km: v } })}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="outline" aria-pressed={placing} onClick={onPlace}>
          <MapPin className="h-3.5 w-3.5" /> {placing ? `Click the map for the ${end}` : `Place the ${end}`}
        </Button>
        {cables.grid && (
          <Button type="button" size="sm" variant="outline" onClick={() => setCables({ grid: null })}>
            <RotateCcw className="h-3.5 w-3.5" /> {toShore ? "Use the nearest coast" : `Clear the ${end}`}
          </Button>
        )}
        {!plan.auto && (
          <Button type="button" size="sm" variant="outline" onClick={() => setCables({ substation: null })}>
            <RotateCcw className="h-3.5 w-3.5" /> {cables.onShore && atSea ? "Back to the nearest coast" : "Best spot for the substation"}
          </Button>
        )}
      </div>
      <p className="text-xs text-ink-600">
        {`${plan.auto ? (cables.onShore && atSea ? "The substation stands on the nearest coast. " : "The substation stands where the farm needs the least cable. ") : ""}Drag the black square to move it. Cables are straight lines and may cross: ${
          atSea ? "reefs, shipping lanes and the seabed" : "roads, slopes and land owners"
        } are not considered. The Financial page uses these lengths.`}
      </p>
    </section>
  );
}
