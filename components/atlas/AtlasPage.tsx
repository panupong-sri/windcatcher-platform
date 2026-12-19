"use client";

import { useChapterLinks } from "@/lib/atlas/useChapterLinks";
import { useFarm } from "@/lib/atlas/useFarm";
import { LayoutChapter } from "./layout/LayoutChapter";
import { ThailandChapter } from "./maps/ThailandChapter";
import { WorldChapter } from "./maps/WorldChapter";
import { SourcesChapter } from "./SourcesChapter";
import { WindChapter } from "./wind/WindChapter";

const CHAPTERS = [
  ["wind-lab", "Wind lab"],
  ["world", "World"],
  ["thailand", "Thailand"],
  ["layout", "Layout and wakes"],
  ["sources", "Sources and limits"],
];

export function AtlasPage() {
  const { data, failed } = useFarm();
  useChapterLinks(!!data);

  return (
    <>
      <div className="mx-auto max-w-[1480px] px-4 pt-10 pb-8 sm:px-6 sm:pt-14">
        <h1 className="text-3xl leading-tight font-semibold text-haze-100 sm:text-4xl">Wind Atlas</h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-haze-300">
          Small differences in wind become big differences in energy, and turbines take wind from each other. Start with one turbine, look
          at the world and zoom into Thailand, then build a farm.
        </p>
        <nav aria-label="Chapters" className="mt-5 flex flex-wrap gap-x-6 gap-y-1 text-sm">
          {CHAPTERS.map(([id, name]) => (
            <a key={id} href={`#${id}`} className="text-haze-100 underline decoration-night-600 underline-offset-4 pointer-coarse:py-2.5 hover:decoration-wind-300">
              {name}
            </a>
          ))}
        </nav>
      </div>
      {data ? (
        <>
          <WindChapter file={data.turbines} roses={data.roses} />
          <WorldChapter />
          <ThailandChapter />
          <LayoutChapter farm={data.farm} roses={data.roses} />
        </>
      ) : failed ? (
        <p role="alert" className="px-6 py-24 text-center text-sm text-wind-300">
          The chart data didn&apos;t load. Check your connection and reload the page.
        </p>
      ) : (
        <p className="px-6 py-24 text-center text-sm text-haze-400">Loading chart data…</p>
      )}
      <SourcesChapter />
    </>
  );
}
