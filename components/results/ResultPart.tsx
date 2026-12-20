import { useId } from "react";

/** One titled part of the results. */
export function ResultPart({ title, hint, action, children }: { title: string; hint: React.ReactNode; action?: React.ReactNode; children: React.ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="min-w-0 space-y-4 border-t border-paper-200 pt-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 max-w-3xl">
          <h3 id={id} className="font-heading text-base font-semibold text-ink-900">
            {title}
          </h3>
          <p className="text-sm text-ink-600">{hint}</p>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
