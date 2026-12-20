import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { cn } from "@/lib/utils";

export type Tile = { label: string; value: string; unit: string; note?: string };

/** Key numbers and what they mean, before any plot. */
export function InShort({ tiles, title, sentences }: { tiles: Tile[]; title: string; sentences: string[] }) {
  return (
    <div className="space-y-6">
      {/* Of five tiles the first is wide until all fit in one row. */}
      <div className={cn("grid grid-cols-2 gap-4", tiles.length === 5 ? "sm:grid-cols-3 lg:grid-cols-5 [&>:first-child]:col-span-2 lg:[&>:first-child]:col-span-1" : "sm:grid-cols-4")}>
        {tiles.map((t) => (
          <div key={t.label} className="border border-paper-200 bg-card p-4">
            <div className="font-mono text-[11px] tracking-wide text-muted-foreground uppercase">{t.label}</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-ink-900">
              {t.value}
              <span className="ml-1 text-sm font-normal text-muted-foreground">{t.unit}</span>
            </div>
            {t.note && <div className="mt-1 text-xs text-muted-foreground">{t.note}</div>}
          </div>
        ))}
      </div>
      {sentences.length > 0 && (
        <AnnotatedCard accent="blueprint">
          <AnnotationLabel className="mb-2 block">{title}</AnnotationLabel>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-700">
            {sentences.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </AnnotatedCard>
      )}
    </div>
  );
}

/** Plots for those who want to look closer. Closed at first. */
export function MoreDetail({ hint, children }: { hint: string; children: React.ReactNode }) {
  return (
    <details className="group border-t border-paper-200 pt-6">
      <summary className="cursor-pointer">
        <h3 className="inline font-heading text-base font-semibold text-ink-900">More detail</h3>
        <span className="ml-2 text-sm text-ink-600">{hint}</span>
      </summary>
      <div className="mt-4 space-y-6">{children}</div>
    </details>
  );
}

const STANDARD_DENSITY = 1.225;

/** How the yearly energy was worked out. */
export function MethodNote({ airDensity, energyScale }: { airDensity: number; energyScale: number }) {
  const diff = Math.round(100 * (airDensity / STANDARD_DENSITY - 1));
  const than = diff === 0 ? "the same as" : `${Math.abs(diff)}% ${diff < 0 ? "below" : "above"}`;
  const gap = Math.abs(100 * (1 / energyScale - 1));
  return (
    <p className="text-xs text-ink-600">
      {`Air density at hub height is ${airDensity.toFixed(2)} kg/m³, ${than} the standard 1.225, and the energy includes this. ` +
        `Yearly energy uses a smooth curve fitted to the wind (Weibull). Adding up the real hours gives ${gap < 0.1 ? "the same total" : `${gap.toFixed(1)}% ${energyScale < 1 ? "more" : "less"}`}. ` +
        "Power by month is scaled to match the yearly energy. Daily power is not scaled."}
    </p>
  );
}
