import { useId } from "react";
import { AnnotatedCard } from "@/components/ui/blueprint";

/** One numbered step of a calculator page. */
export function StepSection({
  n,
  title,
  hint,
  children,
}: {
  n: number;
  title: string;
  hint: React.ReactNode;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="min-w-0 space-y-4">
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="flex size-8 shrink-0 items-center justify-center bg-blueprint-600 font-mono text-sm font-semibold text-white"
        >
          {n}
        </span>
        <div className="min-w-0">
          <h2 id={id} className="font-heading text-lg leading-8 font-semibold text-ink-900">
            {`Step ${n}: ${title}`}
          </h2>
          <p className="text-sm text-ink-600">{hint}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

/** Stands in for a step that needs an earlier one first. */
export function StepPlaceholder({ children }: { children: React.ReactNode }) {
  return (
    <AnnotatedCard dashed className="text-center text-sm text-ink-600">
      {children}
    </AnnotatedCard>
  );
}
