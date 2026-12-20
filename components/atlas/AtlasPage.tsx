"use client";

import { useChapterLinks } from "@/lib/atlas/useChapterLinks";
import { useFarm } from "@/lib/atlas/useFarm";
import { ChapterBar } from "./ChapterBar";
import { PlatformHero } from "./PlatformHero";
import { LayoutChapter } from "./layout/LayoutChapter";
import { ThailandChapter } from "./maps/ThailandChapter";
import { WorldChapter } from "./maps/WorldChapter";
import { SeaChapter } from "./sea/SeaChapter";
import { SizesChapter } from "./sizes/SizesChapter";
import { SourcesChapter } from "./SourcesChapter";
import { SummaryChapter } from "./summary/SummaryChapter";
import { WindChapter } from "./wind/WindChapter";

const CHAPTERS: [id: string, name: string][] = [
  ["world", "World"],
  ["thailand", "Thailand"],
  ["sea", "Sea"],
  ["wind-lab", "One turbine"],
  ["layout", "Layout and wakes"],
  ["sizes", "One big or many small"],
  ["summary", "What moves the cost"],
  ["sources", "Sources"],
];

export function AtlasPage() {
  const { data, failed } = useFarm();
  useChapterLinks(!!data);

  return (
    <>
      <PlatformHero />
      <div className="mx-auto max-w-[1480px] px-4 pt-10 pb-8 sm:px-6">
        <h2 id="atlas" className="scroll-mt-20 text-3xl leading-tight font-semibold text-haze-100 sm:text-4xl">
          Wind Atlas
        </h2>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-haze-300">
          Where is wind power cheap, and why there? Start with the world and zoom in on Thailand and its seas. Then put up one turbine, build a farm where
          turbines take wind from each other, and find out which choice changes the cost most.
        </p>
      </div>
      <ChapterBar chapters={CHAPTERS} />
      {data ? (
        <>
          <WorldChapter />
          <ThailandChapter />
          <SeaChapter />
          <WindChapter file={data.turbines} roses={data.roses} />
          <LayoutChapter farm={data.farm} roses={data.roses} />
          <SizesChapter file={data.turbines} roses={data.roses} />
          <SummaryChapter farm={data.farm} roses={data.roses} file={data.turbines} />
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
