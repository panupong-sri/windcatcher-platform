"use client";

import dynamic from "next/dynamic";

/** WebGL requires `window`, so the 3D canvas must never render during SSR. */
export const Scene = dynamic(() => import("./Scene").then((m) => m.Scene), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-paper-50 font-mono text-xs text-muted-foreground uppercase">
      Loading 3D scene…
    </div>
  ),
});

export type { SceneTurbine, WakeDisplay } from "./Scene";
