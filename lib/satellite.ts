/** Satellite tiles from MapTiler's free plan: non-commercial sites only, with
 * their credit and logo on the map. */
const KEY = process.env.NEXT_PUBLIC_MAPTILER_KEY;
export const HAS_SATELLITE = !!KEY;

export const MAPTILER_LOGO = "https://api.maptiler.com/resources/logo.svg";
export const MAP_CREDIT =
  '<a href="https://www.maptiler.com/copyright/" target="_blank" rel="noopener">&copy; MapTiler</a> <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">&copy; OpenStreetMap contributors</a>';

export type Tiles = { url: string; maxZoom: number; tileSize: number };

/** Asks MapTiler for the tile address. Fails when the key is wrong, blocked or
 * over its limit. */
export async function loadTiles(signal: AbortSignal): Promise<Tiles> {
  const r = await fetch(`https://api.maptiler.com/tiles/satellite-v2/tiles.json?key=${KEY}`, { signal });
  if (!r.ok) throw new Error(`MapTiler answered ${r.status}`);
  const { tiles, maxzoom, tileSize } = (await r.json()) as { tiles: string[]; maxzoom?: number; tileSize?: number };
  return { url: tiles[0], maxZoom: maxzoom ?? 20, tileSize: tileSize ?? 512 };
}
