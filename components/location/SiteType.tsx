"use client";

import { Mountain, Waves } from "lucide-react";
import { NumberField } from "@/components/farm/optimizer/fields";
import { Button } from "@/components/ui/button";
import { useSiteFacts } from "@/lib/shore";
import { FIXED_LIMIT, siteTypeOf } from "@/lib/siteType";
import { useWindCatcherStore } from "@/lib/store";
import { cn } from "@/lib/utils";

const KINDS = [
  { atSea: false, label: "Onshore", icon: Mountain },
  { atSea: true, label: "Offshore", icon: Waves },
];
/** Closer than this, the coast on the map may be wrong. */
const SURE_KM = 2;

/** Onshore or offshore, with the water depth. It sets every starting cost. */
export function SiteType() {
  const { goal, setAtSea, setDepth, depthTyped, location } = useWindCatcherStore();
  const facts = useSiteFacts();
  const depthM = goal.depthM ?? null;
  const atSea = depthM !== null;
  const wrong = facts && facts.shoreKm > SURE_KM && facts.onLand === atSea;
  const known = facts?.depthM ?? null;
  const round = (v: number) => (v < 10 ? v.toFixed(1) : Math.round(v));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="text-sm font-medium text-ink-900">Where is the farm?</span>
        <div role="group" aria-label="Where the farm is" className="flex gap-1.5">
          {KINDS.map(({ atSea: kind, label, icon: Icon }) => (
            <button
              key={label}
              type="button"
              aria-pressed={atSea === kind}
              onClick={() => atSea !== kind && setAtSea(kind)}
              className={cn("flex items-center gap-1.5 border px-3 py-1.5 text-xs", atSea === kind ? "border-wind-500 bg-wind-50 text-wind-700" : "border-paper-200 text-ink-600")}
            >
              <Icon className="h-3.5 w-3.5" /> {label}
            </button>
          ))}
        </div>
      </div>
      {wrong && (
        <div role="status" className="flex flex-wrap items-center gap-3 border border-paper-200 bg-paper-50 p-3 text-sm text-ink-900">
          <span>{facts.onLand ? "This place looks to be on land." : `This place looks to be at sea, about ${round(facts.shoreKm)} km from shore.`}</span>
          <Button type="button" size="sm" variant="outline" onClick={() => setAtSea(!atSea)}>{`Switch to ${facts.onLand ? "onshore" : "offshore"}`}</Button>
        </div>
      )}
      {atSea && (
        <div className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
          <NumberField
            label="Water depth (m)"
            hint={
              depthTyped
                ? known !== null && known !== depthM ? `The Atlas data says ${known} m here.` : "As you typed. One depth is used for the whole farm."
                : known !== null ? "From NOAA's seabed map, averaged over about 5 km. Type your own if you know it." : location ? "We have no depth for this place, so this is only a guess. Please type it." : "Filled in for the seas around Thailand once you choose a place."
            }
            value={depthM}
            min={1}
            max={3000}
            onChange={setDepth}
          />
          <p className="self-center text-sm text-ink-700">
            {siteTypeOf(depthM) === "fixed"
              ? `Up to ${FIXED_LIMIT} m, turbines stand on the seabed.`
              : `Deeper than ${FIXED_LIMIT} m, turbines float on moored platforms, which cost about a third more.`}
            {facts && !facts.onLand && ` The nearest shore is about ${round(facts.shoreKm)} km away.`}
          </p>
        </div>
      )}
      <p className="text-xs text-ink-500">Switching sets new starting values for build and running cost, turbulence and cables, and clears your own unit costs and the last simulation.</p>
    </div>
  );
}
