/** Whether a place is at sea, the nearest shore, and the water depth around Thailand. */
import { useEffect } from "react";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import { unpackSea, type Sea, type SeaFile } from "./atlas/sea";
import { json } from "./atlas/useFarm";
import { useWindCatcherStore } from "./store";
import type { LatLng } from "./sitePolygon";
import type { Location } from "./types";

export type SiteFacts = {
  /** The place these belong to. */
  lat: number; lon: number;
  onLand: boolean;
  /** Closest point of the coast on a map good to about a kilometre. */
  shore: LatLng;
  shoreKm: number;
  /** Null outside the seas around Thailand, or close to the beach. */
  depthM: number | null;
};

const RAD = Math.PI / 180;
const KM = 111.2;
type Ring = [number, number][];

/** Inside or outside, and the closest point on any coast. */
export function findShore(rings: Ring[], { lat, lon }: Location): { onLand: boolean; shore: LatLng; shoreKm: number } {
  const shrink = Math.cos(lat * RAD);
  let onLand = false;
  let least = Infinity;
  let shore = { lat, lng: lon };
  for (const ring of rings) {
    for (let i = 1; i < ring.length; i++) {
      const [[ax, ay], [bx, by]] = [ring[i - 1], ring[i]];
      if (ay > lat !== by > lat && lon < ax + ((lat - ay) * (bx - ax)) / (by - ay)) onLand = !onLand;
      const [dx, dy] = [(bx - ax) * shrink, by - ay];
      const t = Math.min(1, Math.max(0, ((lon - ax) * shrink * dx + (lat - ay) * dy) / (dx * dx + dy * dy || 1)));
      const at = { lat: ay + t * (by - ay), lng: ax + t * (bx - ax) };
      const d = Math.hypot((at.lng - lon) * shrink, at.lat - lat);
      if (d < least) [least, shore] = [d, at];
    }
  }
  return { onLand, shore, shoreKm: least * KM };
}

export function depthAt(sea: Sea, { lat, lon }: Location): number | null {
  const row = Math.floor((lat - sea.south) / sea.step);
  const col = Math.floor((lon - sea.west) / sea.step);
  const i = sea.cells.row.findIndex((r, n) => r === row && sea.cells.col[n] === col);
  return i < 0 ? null : sea.cells.depth[i];
}

let coast: Promise<Ring[]> | null = null;
let thaiSea: Promise<Sea> | null = null;

function loadCoast(): Promise<Ring[]> {
  coast ??= import("world-atlas/land-50m.json").then((file) => {
    const world = (file.default ?? file) as unknown as Topology<{ land: GeometryCollection }>;
    return feature(world, world.objects.land).features.flatMap(({ geometry: g }) => (g.type === "Polygon" ? g.coordinates : g.type === "MultiPolygon" ? g.coordinates.flat() : [])) as Ring[];
  });
  coast.catch(() => (coast = null));
  return coast;
}

async function look(at: Location): Promise<SiteFacts> {
  const near = at.lat > 5 && at.lat < 14 && at.lon > 95 && at.lon < 104;
  if (near) {
    thaiSea ??= json<SeaFile>("sea.json").then(unpackSea);
    thaiSea.catch(() => (thaiSea = null));
  }
  // The depth is a help only, so the rest goes on without it.
  const [rings, sea] = await Promise.all([loadCoast(), near ? thaiSea!.catch(() => null) : null]);
  return { lat: at.lat, lon: at.lon, ...findShore(rings, at), depthM: sea && depthAt(sea, at) };
}

/** Looks up the chosen site once and keeps the answer in the store. */
export function useSiteFacts(): SiteFacts | null {
  const { location, facts, setFacts } = useWindCatcherStore();
  const known = facts && location && facts.lat === location.lat && facts.lon === location.lon ? facts : null;
  useEffect(() => {
    if (!location || known) return;
    let gone = false;
    look(location).then((f) => !gone && setFacts(f), () => {});
    return () => {
      gone = true;
    };
  }, [location, known, setFacts]);
  return known;
}
