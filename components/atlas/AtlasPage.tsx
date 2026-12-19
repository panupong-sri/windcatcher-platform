"use client";

import { useChapterLinks } from "@/lib/atlas/useChapterLinks";
import { useFarm } from "@/lib/atlas/useFarm";
import { LayoutChapter } from "./layout/LayoutChapter";
import { SourcesChapter } from "./SourcesChapter";

export function AtlasPage() {
  useChapterLinks();
  const { data, failed } = useFarm();

  return (
    <>
      <div className="mx-auto max-w-[1480px] px-4 pt-10 pb-8 sm:px-6 sm:pt-14">
        <h1 className="text-3xl leading-tight font-semibold text-haze-100 sm:text-4xl">Wind Atlas</h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-haze-300">
          Every turbine leaves slower wind behind it, and the next one pays for it. See how much a farm can win back by facing the right way.
        </p>
      </div>
      {data ? (
        <LayoutChapter farm={data.farm} roses={data.roses} />
      ) : failed ? (
        <p role="alert" className="px-6 py-24 text-center text-sm text-wind-300">
          The chart data didn&apos;t load. Check your connection and reload the page.
        </p>
      ) : (
        <p className="px-6 py-24 text-center text-sm text-haze-400">Loading wake data…</p>
      )}
      <SourcesChapter />
    </>
  );
}
