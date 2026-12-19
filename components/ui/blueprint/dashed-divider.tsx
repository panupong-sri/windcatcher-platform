import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * Dashed rule reserved for inactive / optional / "measurement" states —
 * an unselected map region, an inactive form section, a "coming soon" card.
 */
export function DashedDivider({ className, ...props }: ComponentProps<"hr">) {
  return (
    <hr
      className={cn("border-t border-dashed border-paper-200", className)}
      {...props}
    />
  );
}
