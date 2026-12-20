"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { MonthDay } from "@/components/charts/MonthDay";
import { MonthRose } from "@/components/charts/MonthRose";
import { WindClock } from "@/components/charts/WindClock";
import { AnnotatedCard } from "@/components/ui/blueprint";
import { monthInsight, MONTHS } from "@/lib/siteInsight";
import type { SiteDetails } from "@/lib/types";
import { usePicked } from "@/lib/yearPick";
import { ResultPart } from "./ResultPart";

/** The clock chooses a month; the card beside it shows that month. */
export function WindThroughYear({ details, cutInMs, ti }: { details: SiteDetails; cutInMs: number; /** Only when the wake model uses it. */ ti?: number }) {
  const picked = usePicked(details);
  const { month, setMonth } = picked;
  const { wind, years } = details;
  return (
    <ResultPart title="The wind through the year" hint="Turn the clock to see how the wind's direction, speed and daily rhythm change with the season.">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <WindClock wind={wind} years={years} picked={picked} />
        <AnnotatedCard accent="wind" className="min-w-0 space-y-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-heading text-xl font-semibold text-ink-900" aria-live="polite">
                {MONTHS[month]}
              </h4>
              <div className="flex gap-1.5">
                {[
                  { label: "Previous month", step: -1, Icon: ChevronLeft },
                  { label: "Next month", step: 1, Icon: ChevronRight },
                ].map(({ label, step, Icon }) => (
                  <button key={label} type="button" aria-label={label} onClick={() => setMonth(month + step)} className="flex size-8 items-center justify-center border border-paper-200 text-ink-700 hover:bg-paper-50 pointer-coarse:size-10">
                    <Icon className="size-4" />
                  </button>
                ))}
              </div>
            </div>
            <p className="mt-1 text-sm text-ink-700">{monthInsight(wind, month)}</p>
            <p className="mt-1 text-xs text-ink-500">{`All ${MONTHS[month]} hours of ${years[0]} to ${years[years.length - 1]}. Every month uses the same scales.`}</p>
          </div>
          <MonthRose wind={wind} month={month} />
          <MonthDay wind={wind} month={month} cutInMs={cutInMs} />
        </AnnotatedCard>
      </div>
      {ti !== undefined && <p className="text-xs text-ink-600">{`Turbulence is assumed to be ${Number((ti * 100).toFixed(1))}% all year. The weather data does not include it.`}</p>}
    </ResultPart>
  );
}
