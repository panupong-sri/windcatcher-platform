import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const cornerVariants = cva("absolute h-3 w-3 border-current transition-colors", {
  variants: {
    accent: {
      blueprint: "text-blueprint-400 group-hover:text-blueprint-600",
      wind: "text-wind-500 group-hover:text-wind-700",
      neutral: "text-paper-200 group-hover:text-ink-600",
    },
  },
  defaultVariants: {
    accent: "blueprint",
  },
});

const cardVariants = cva(
  "group relative bg-card p-4 sm:p-6",
  {
    variants: {
      dashed: {
        true: "border border-dashed border-paper-200",
        false: "border border-paper-200 shadow-draft",
      },
    },
    defaultVariants: {
      dashed: false,
    },
  }
);

type AnnotatedCardProps = ComponentProps<"div"> &
  VariantProps<typeof cornerVariants> &
  VariantProps<typeof cardVariants>;

/**
 * A card with schematic corner-bracket registration marks, in place of
 * blurred box-shadow elevation — the load-bearing visual motif tying
 * every panel back to the "blueprint" design language.
 */
export function AnnotatedCard({
  className,
  accent,
  dashed,
  children,
  ...props
}: AnnotatedCardProps) {
  const corner = cornerVariants({ accent });
  return (
    <div className={cn(cardVariants({ dashed }), className)} {...props}>
      <span className={cn(corner, "top-0 left-0 border-t-2 border-l-2")} />
      <span className={cn(corner, "top-0 right-0 border-t-2 border-r-2")} />
      <span className={cn(corner, "bottom-0 left-0 border-b-2 border-l-2")} />
      <span className={cn(corner, "bottom-0 right-0 border-b-2 border-r-2")} />
      {children}
    </div>
  );
}
