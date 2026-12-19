import { useCallback, useEffect, useState } from "react";
import type { FeatureCollection, MultiLineString } from "geojson";
import { feature, mesh } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import type { Finance, World } from "./maps";
import { json } from "./useFarm";

export type Outline = { land: FeatureCollection; borders: MultiLineString };

function outline(topology: Topology): Outline {
  const all = topology.objects.countries as GeometryCollection;
  // 010 is Antarctica.
  const kept: GeometryCollection = { ...all, geometries: all.geometries.filter((g) => g.id !== "010") };
  return { land: feature(topology, kept) as FeatureCollection, borders: mesh(topology, kept, (a, b) => a !== b) };
}

type Loaded = { data: World; finance: Finance; outline: Outline };
let pending: Promise<Loaded> | null = null;

function load(): Promise<Loaded> {
  pending ??= Promise.all([json<World>("world.json"), json<Finance>("finance.json"), import("world-atlas/countries-50m.json")]).then(
    ([data, finance, shapes]) => ({ data, finance, outline: outline((shapes.default ?? shapes) as unknown as Topology) }),
    (e) => {
      pending = null;
      throw e;
    },
  );
  return pending;
}

/** Loads the map once its chapter is close to the screen. */
export function useWorld(): [(el: HTMLElement | null) => (() => void) | void, Loaded | null, boolean] {
  const [near, setNear] = useState(false);
  const [data, setData] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const ref = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const watch = new IntersectionObserver(([entry]) => entry.isIntersecting && setNear(true), { rootMargin: "800px" });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    if (!near) return;
    let live = true;
    load().then(
      (d) => live && setData(d),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [near]);
  return [ref, data, failed];
}
