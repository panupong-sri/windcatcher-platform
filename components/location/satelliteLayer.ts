import L from "leaflet";
import { loadTiles, MAP_CREDIT, MAPTILER_LOGO } from "@/lib/satellite";

const Logo = L.Control.extend({
  onAdd() {
    const link = L.DomUtil.create("a");
    link.href = "https://www.maptiler.com";
    link.target = "_blank";
    link.rel = "noopener";
    const img = L.DomUtil.create("img", "", link);
    img.src = MAPTILER_LOGO;
    img.alt = "MapTiler";
    img.height = 22;
    return link;
  },
});

/** Puts satellite pictures, with their credit, under a map. Returns a function that removes them. */
export function addSatellite(map: L.Map, onFail: () => void): () => void {
  const stop = new AbortController();
  const logo = new Logo({ position: "bottomleft" }).addTo(map);
  let layer: L.TileLayer | null = null;
  loadTiles(stop.signal)
    .then(({ url, maxZoom, tileSize }) => {
      let loaded = false;
      let errors = 0;
      layer = L.tileLayer(url, { tileSize, zoomOffset: tileSize === 512 ? -1 : 0, minZoom: 1, maxNativeZoom: maxZoom, maxZoom: 21, attribution: MAP_CREDIT })
        .on("tileload", () => (loaded = true))
        // Over the monthly limit every tile fails; one missing tile is normal.
        .on("tileerror", () => {
          errors += 1;
          if (!loaded && errors >= 3) onFail();
        })
        .addTo(map);
    })
    .catch(() => !stop.signal.aborted && onFail());
  return () => {
    stop.abort();
    layer?.remove();
    logo.remove();
  };
}
