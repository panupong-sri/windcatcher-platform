"use client";

import { useDeferredValue, useMemo } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { extremes, freeEnergy, turnCurve, type Farm, type Rose } from "@/lib/atlas/layout";
import { useMapStore } from "@/lib/atlas/store";
import { choicesInsight, costChoices } from "@/lib/atlas/summary";
import { costCaution } from "@/lib/atlas/thailandInsights";
import { loadThailand, useNearby, type LoadedThailand } from "@/lib/atlas/useWorld";
import type { TurbineFile } from "@/lib/atlas/wind";
import { ChapterIntro, Panel } from "../ui";
import { CostRanges } from "./CostRanges";

type Props = { farm: Farm; roses: Rose[]; file: TurbineFile };

const NEXT = [
  { href: "/turbine", title: "Try one turbine", text: "Read the wind at a place you choose and see a year of energy." },
  { href: "/farm", title: "Design a farm", text: "Place up to 60 turbines and see what the wakes take." },
  { href: "/wiki", title: "Learn the physics", text: "The ideas behind these numbers, with figures to play with." },
];

export function SummaryChapter(props: Props) {
  const [ref, loaded, failed] = useNearby(loadThailand);
  return (
    <section ref={ref} aria-labelledby="summary" className="mx-auto max-w-[1480px] border-t border-night-700 px-4 py-12 sm:px-6">
      <ChapterIntro id="summary" title="What moves the cost most?">
        Back to where the Atlas began: the cost of a kWh. Take one farm on windy Thai land, change one choice at a time, and compare everything
        from the chapters above on one scale.
      </ChapterIntro>
      {loaded ? (
        <Choices {...props} {...loaded} />
      ) : (
        <p role={failed ? "alert" : undefined} className="py-40 text-center text-sm text-haze-400">
          {failed ? "The Thailand data didn't load. Check your connection and reload the page." : "Loading…"}
        </p>
      )}
      <ul className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
        {NEXT.map(({ href, title, text }) => (
          <li key={href}>
            <Link href={href} className="group block h-full border border-night-700 bg-night-900 p-4 transition-colors hover:border-wind-500 focus-visible:outline-2 focus-visible:outline-wind-300 sm:p-5">
              <span className="flex items-center justify-between gap-3 text-[15px] font-semibold text-haze-100">
                {title}
                <ArrowRight aria-hidden className="size-4 text-wind-300 transition-transform group-hover:translate-x-0.5" />
              </span>
              <span className="mt-1 block text-[13px] leading-relaxed text-haze-300">{text}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Choices({ farm, roses, file, data, extra, farms }: Props & LoadedThailand) {
  const costs = useDeferredValue(useMapStore((s) => s.costs));
  const rose = roses.find((r) => r.id === "huaibong")!;
  const angle = useMemo(() => {
    const curve = turnCurve(farm, freeEnergy(farm, rose), { layout: "square", spacing: 5, model: "NOJ" });
    const { best, worst } = extremes(curve);
    return { best: curve[best], worst: curve[worst] };
  }, [farm, rose]);
  const { base, choices } = useMemo(
    () => costChoices({ country: data.country, extra, costs, file, wind: rose.at100!, angle }),
    [data, extra, costs, file, rose, angle],
  );
  const caution = costCaution(farms, costs);
  return (
    <div className="mt-6">
      <Panel
        title="One choice at a time"
        hint="Cost of a kWh, US cents. The dashed line is the starting farm: Vestas V80 turbines, 100 m towers, the windiest 10% of Thai land and the same financing as everywhere. Each bar runs from the dearer choice to the cheaper one."
        insight={choicesInsight(choices)}
      >
        <CostRanges base={base} choices={choices} />
        <p className="mt-4 text-xs leading-relaxed text-haze-400">
          The choices work together, so their savings don&apos;t simply add up. Costs follow the{" "}
          <a href="#costs" className="text-haze-100 underline underline-offset-2">
            cost panel
          </a>
          {" "}in the World chapter.
        </p>
        {caution && <p className="mt-3 border-l-2 border-haze-400 pl-3 text-xs leading-relaxed text-haze-300">{caution}</p>}
      </Panel>
    </div>
  );
}
