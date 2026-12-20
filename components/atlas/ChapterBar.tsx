"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/** Chapter links that stay below the page header and mark where the reader is. */
export function ChapterBar({ chapters }: { chapters: [id: string, name: string][] }) {
  const bar = useRef<HTMLElement>(null);
  const [current, setCurrent] = useState("");

  useEffect(() => {
    const header = document.querySelector("header");
    const root = document.documentElement;
    const measure = () => {
      const top = header?.offsetHeight ?? 0;
      root.style.setProperty("--header", `${top}px`);
      root.style.setProperty("--bars", `${top + (bar.current?.offsetHeight ?? 0)}px`);
    };
    measure();
    const watch = new ResizeObserver(measure);
    if (header) watch.observe(header);
    if (bar.current) watch.observe(bar.current);

    let frame = 0;
    const find = () => {
      frame = 0;
      const line = innerHeight * 0.4;
      setCurrent(chapters.findLast(([id]) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < line)?.[0] ?? "");
    };
    const onScroll = () => (frame ||= requestAnimationFrame(find));
    onScroll();
    addEventListener("scroll", onScroll, { passive: true });
    return () => {
      watch.disconnect();
      cancelAnimationFrame(frame);
      removeEventListener("scroll", onScroll);
    };
  }, [chapters]);

  // On narrow screens the row scrolls sideways, so keep the current link in view.
  useEffect(() => {
    const row = bar.current?.firstElementChild;
    const link = row?.querySelector<HTMLElement>("[aria-current]");
    if (row && link) row.scrollTo({ left: link.offsetLeft - (row.clientWidth - link.offsetWidth) / 2, behavior: "smooth" });
  }, [current]);

  return (
    <nav ref={bar} aria-label="Chapters" className="sticky top-[var(--header,4rem)] z-[1000] border-y border-night-700 bg-night-950/95 backdrop-blur">
      <div className="relative mx-auto flex max-w-[1480px] gap-x-6 overflow-x-auto px-4 [scrollbar-width:none] sm:px-6">
        {chapters.map(([id, name]) => (
          <a
            key={id}
            href={`#${id}`}
            aria-current={id === current ? "location" : undefined}
            className={cn(
              "shrink-0 border-b-2 py-2.5 text-[13px] whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-wind-300 pointer-coarse:py-3",
              id === current ? "border-wind-500 text-haze-100" : "border-transparent text-haze-400 hover:text-haze-100",
            )}
          >
            {name}
          </a>
        ))}
      </div>
    </nav>
  );
}
