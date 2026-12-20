import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { cn } from "@/lib/utils";

/** Colours of the hand-drawn result charts. */
export const INK = { grid: "#E9EEF5", axis: "#b9c6d6", text: "#3C4859", strong: "#17202B", wind: "#1ca89c", direction: "#2f73b8", power: "#0e6e66" };

/** What is picked on the plots of the year: the clock's hand. */
export const HAND = "#d97706";
/** Wind or power from little to much, dark enough on white at the low end. */
export const SPEED_RAMP = ["#58c0b5", "#1ca89c", "#0e6e66", "#073d3f"];
/** Four speed bands from the same hue. */
export const BAND_COLORS = ["#58c0b5", "#21968b", "#0b6a63", "#073d3f"];

/** Energy lost to wakes, from a little to a lot. */
export const LOSS_RAMP = ["#e9a08a", "#cf6a4c", "#a63f25", "#6b2110"];
export const LOST = "#b3462f";

/** Round step that splits 0…max into at most `count` parts. */
export function ticksTo(max: number, count = 4): number[] {
  const raw = Math.max(max, 1e-9) / count;
  const base = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * base).find((s) => s >= raw * 0.999) ?? raw;
  const n = Math.ceil(max / step - 1e-6);
  return Array.from({ length: Math.max(1, n) + 1 }, (_, i) => Number((i * step).toPrecision(6)));
}

export function ChartCard({ title, hint, action, children }: { title: string; hint?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <AnnotatedCard accent="wind" className="min-w-0">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <AnnotationLabel className="block">{title}</AnnotationLabel>
          {hint && <p className="mt-1 text-xs text-ink-600">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </AnnotatedCard>
  );
}

/** The line under a chart that names the point being hovered. */
export function Readout({ children }: { children: React.ReactNode }) {
  return <p className="mt-2 min-h-8 text-xs text-ink-600">{children}</p>;
}

/** A few small buttons, one of them on. */
export function Choices({ label, options, value, onChange }: { label: string; options: string[]; value: number; onChange: (i: number) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
      {options.map((text, i) => (
        <button
          key={text}
          type="button"
          aria-pressed={i === value}
          onClick={() => onChange(i)}
          className={cn("border px-2 py-0.5 font-mono text-[11px]", i === value ? "border-wind-500 bg-wind-50 text-wind-700" : "border-paper-200 text-ink-600")}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
