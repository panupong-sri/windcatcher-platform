"use client";

import dynamic from "next/dynamic";

/** Leaflet requires `window`, so the map must never render during SSR. */
export const PinMap = dynamic(() => import("./PinMap").then((m) => m.PinMap), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-paper-50 font-mono text-xs text-muted-foreground uppercase">
      Loading map…
    </div>
  ),
});
