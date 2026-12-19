import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { PowerCurveChart } from "@/components/charts/PowerCurveChart";
import type { TurbineSpec, TurbineCurve } from "@/lib/types";

function specRows(spec: TurbineSpec): [string, string][] {
  return [
    ["Rated power", `${spec.ratedKw.toLocaleString()} kW`],
    ["Rotor diameter", `${spec.rotorDiameterM} m`],
    ["Hub height", `${spec.hubHeightM} m`],
    ["Cut-in speed", `${spec.cutInMs} m/s`],
    ["Rated speed", `${spec.ratedMs} m/s`],
    ["Cut-out speed", `${spec.cutOutMs} m/s`],
    ["Swept area", `${Math.round(Math.PI * (spec.rotorDiameterM / 2) ** 2).toLocaleString()} m²`],
  ];
}

export function TurbineSpecCard({ label, spec, curve }: { label: string; spec: TurbineSpec; curve: TurbineCurve }) {
  return (
    <div className="space-y-4">
      <AnnotatedCard accent="wind">
        <AnnotationLabel className="mb-2 block">{label}</AnnotationLabel>
        <table className="w-full text-xs">
          <tbody>
            {specRows(spec).map(([k, v]) => (
              <tr key={k} className="border-b border-paper-100 last:border-b-0">
                <td className="py-1 pr-2 text-muted-foreground">{k}</td>
                <td className="py-1 text-right font-mono text-ink-900">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </AnnotatedCard>
      <PowerCurveChart curve={curve} spec={spec} />
    </div>
  );
}
