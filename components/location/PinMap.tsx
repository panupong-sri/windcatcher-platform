"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import L from "leaflet";
import { loadTiles, MAP_CREDIT, MAPTILER_LOGO } from "@/lib/satellite";
import type { Location } from "@/lib/types";

const markerIcon = L.icon({
  iconUrl: "/leaflet/marker-icon.png",
  iconRetinaUrl: "/leaflet/marker-icon-2x.png",
  shadowUrl: "/leaflet/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

const round = (v: number, digits: number) => Number(v.toFixed(digits));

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

/** Satellite map for placing the site pin. */
export function PinMap({
  location,
  onLocationChange,
  onFail,
}: {
  location: Location | null;
  onLocationChange: (loc: Location) => void;
  /** Called when the imagery can't be loaded. */
  onFail: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const pins = useRef<L.LayerGroup | null>(null);

  // The map repeats sideways, so a click can land beyond 180 degrees.
  const place = useEffectEvent((at: L.LatLng) => {
    const { lat, lng } = at.wrap();
    onLocationChange({ lat: round(lat, 5), lon: round(lng, 5) });
  });
  const fail = useEffectEvent(onFail);
  const start = useEffectEvent((): [L.LatLngExpression, number] =>
    location ? [[location.lat, location.lon], 8] : [[55.52, 7.9], 3],
  );

  useEffect(() => {
    const stop = new AbortController();
    const m = L.map(box.current!).setView(...start());
    map.current = m;
    pins.current = L.layerGroup().addTo(m);
    new Logo({ position: "bottomleft" }).addTo(m);
    m.on("click", (e) => place(e.latlng));
    loadTiles(stop.signal)
      .then(({ url, maxZoom, tileSize }) => {
        let loaded = false;
        let errors = 0;
        L.tileLayer(url, { tileSize, zoomOffset: tileSize === 512 ? -1 : 0, minZoom: 1, maxNativeZoom: maxZoom, maxZoom: 21, attribution: MAP_CREDIT })
          .on("tileload", () => (loaded = true))
          // Over the monthly limit every tile fails; one missing tile is normal.
          .on("tileerror", () => {
            errors += 1;
            if (!loaded && errors >= 3) fail();
          })
          .addTo(m);
      })
      .catch(() => !stop.signal.aborted && fail());
    return () => {
      stop.abort();
      m.remove();
      map.current = null;
    };
  }, []);

  const lat = location?.lat;
  const lon = location?.lon;
  useEffect(() => {
    const m = map.current;
    const group = pins.current;
    if (!m || !group) return;
    group.clearLayers();
    if (lat === undefined || lon === undefined) return;
    const pin = L.marker([lat, lon], { icon: markerIcon, draggable: true, alt: "Site location" }).addTo(group);
    pin.on("dragend", () => place(pin.getLatLng()));
    m.setView([lat, lon], m.getZoom() < 6 ? 8 : m.getZoom());
  }, [lat, lon]);

  return <div ref={box} className="h-full w-full" />;
}
