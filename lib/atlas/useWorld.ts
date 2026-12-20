import { useCallback, useEffect, useState } from "react";
import type { FeatureCollection, MultiLineString } from "geojson";
import { feature, mesh } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import type { Daily } from "./daily";
import type { Finance, World } from "./maps";
import { withMonths, type Farms, type ThailandFile } from "./thailand";
import { unpackSea, type SeaFile } from "./sea";
import type { SizeFile } from "./sizes";
import { json } from "./useFarm";
import { unpackHours, type HoursFile } from "./windYear";

export type Outline = { land: FeatureCollection; borders: MultiLineString };

function outline(topology: Topology): Outline {
  const all = topology.objects.countries as GeometryCollection;
  // 010 is Antarctica.
  const kept: GeometryCollection = { ...all, geometries: all.geometries.filter((g) => g.id !== "010") };
  return { land: feature(topology, kept) as FeatureCollection, borders: mesh(topology, kept, (a, b) => a !== b) };
}

/** Runs a loader once, and again only after it failed. */
function once<T>(start: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | null = null;
  return () =>
    (pending ??= start().catch((e) => {
      pending = null;
      throw e;
    }));
}

const finance = once(() => json<Finance>("finance.json"));

export const loadWorld = once(async () => {
  const [data, money, shapes] = await Promise.all([json<World>("world.json"), finance(), import("world-atlas/countries-50m.json")]);
  return { data, finance: money, outline: outline((shapes.default ?? shapes) as unknown as Topology) };
});
export type LoadedWorld = Awaited<ReturnType<typeof loadWorld>>;

export const loadDaily = once(() => json<Daily>("daily.json"));

export const loadHours = once(async () => unpackHours(await json<HoursFile>("hours.json")));

export const loadSizes = once(() => json<SizeFile>("sizes.json"));

export const loadThailand = once(async () => {
  const [file, money, farms, shapes] = await Promise.all([
    json<ThailandFile>("thailand.json"),
    finance(),
    json<Farms>("farms.json"),
    json<Topology>("thailand-map.json"),
  ]);
  const all = shapes.objects.provinces as GeometryCollection;
  const borders = mesh(shapes, all, (a, b) => a !== b);
  return { data: withMonths(file), extra: money.extra.THA, farms, outline: { land: feature(shapes, all) as FeatureCollection, borders } };
});
export type LoadedThailand = Awaited<ReturnType<typeof loadThailand>>;

export const loadSea = once(async () => {
  const [file, thailand, shapes] = await Promise.all([json<SeaFile>("sea.json"), loadThailand(), import("world-atlas/countries-50m.json")]);
  return { ...thailand, sea: unpackSea(file), coast: outline((shapes.default ?? shapes) as unknown as Topology).land };
});
export type LoadedSea = Awaited<ReturnType<typeof loadSea>>;

/** Loads map data once its chapter is close to the screen. */
export function useNearby<T>(load: () => Promise<T>): [(el: HTMLElement | null) => (() => void) | void, T | null, boolean] {
  const [near, setNear] = useState(false);
  const [data, setData] = useState<T | null>(null);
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
  }, [near, load]);
  return [ref, data, failed];
}
