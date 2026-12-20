import Link from "next/link";
import { CablePlanView } from "@/components/farm/CablePlanView";
import type { FarmDesign } from "@/lib/finance/costs";
import { SITE_NAMES } from "@/lib/siteType";

const n = (v: number, digits: number) => v.toLocaleString("en", { minimumFractionDigits: digits, maximumFractionDigits: digits });

export function DesignSummary({ farm }: { farm: FarmDesign }) {
  const { spec, cables, type } = farm;
  const count = cables.circuits.length;
  const atSea = type !== "land";
  const link = cables.exports ? "Cable to shore" : "Line to the grid";
  const from = { shore: "to the nearest coast", map: "straight line on the map", typed: "as you typed" };
  const facts: [string, string, string][] = [
    ["Site", atSea ? "Offshore" : "Onshore", atSea ? `${SITE_NAMES[type].split(", ")[1]}, ${n(farm.depthM!, 0)} m deep` : "Costs of wind farms on land"],
    ["Turbines", `${farm.count}`, farm.label],
    ["Farm size", `${n(farm.mw, 1)} MW`, `${n(spec.ratedKw, 0)} kW each, hub ${n(spec.hubHeightM, 0)} m`],
    ["Energy a year", `${n(farm.aepGwh, 1)} GWh`, `after ${farm.wakeLossPct.toFixed(1)}% wake loss`],
    ["Cables", `${n(cables.km, 1)} km`, `${count} ${count === 1 ? "circuit" : "circuits"} to the substation${farm.onShore ? " on shore" : ""}`],
    [link, cables.gridFrom || farm.onShore ? `${n(cables.gridKm, 1)} km` : "Not set", cables.gridFrom ? `${cables.exports > 1 ? `${cables.exports} cables, ` : ""}${from[cables.gridFrom]}` : "costs nothing until you set it"],
    atSea ? ["Sea area", `${n(farm.landKm2, 2)} km²`, "the lease is priced per MW"] : ["Land", `${n(farm.landKm2, 2)} km²`, "sets the land rent"],
    ...(atSea ? [] : [["Roads", `${n(farm.roadKm, 1)} km`, "shortest network between turbines"] as [string, string, string]]),
  ];
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[3fr_2fr]">
      <dl className="grid grid-cols-2 gap-4 [&>:last-child:nth-child(odd)]:col-span-2">
        {facts.map(([label, value, note]) => (
          <div key={label} className="min-w-0 border border-paper-200 bg-card p-4">
            <dt className="font-mono text-[11px] tracking-wide text-muted-foreground uppercase">{label}</dt>
            <dd className="mt-1 font-mono text-xl font-semibold text-ink-900">{value}</dd>
            <dd className="mt-1 text-xs break-words text-muted-foreground">{note}</dd>
          </div>
        ))}
      </dl>
      <div className="min-w-0">
        <CablePlanView plan={cables} />
        <p className="mt-2 text-xs">
          <Link href="/farm" className="text-blueprint-600 hover:underline">
            Move the substation or grid point on Wind Farm Design
          </Link>
        </p>
      </div>
    </div>
  );
}
