import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * Small mono, uppercase, letter-spaced caption used near charts/maps/figures,
 * e.g. "FIG. 2 — MONTHLY YIELD" or "LAT 13.75 / LON 100.52".
 */
export function AnnotationLabel({
  className,
  ...props
}: ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "inline-block font-mono text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase",
        className
      )}
      {...props}
    />
  );
}
