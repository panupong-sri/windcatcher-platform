import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";

/** Colours of the hand-drawn result charts. */
export const INK = { grid: "#E9EEF5", axis: "#b9c6d6", text: "#3C4859", strong: "#17202B", wind: "#1ca89c", direction: "#2f73b8", power: "#0e6e66" };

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
