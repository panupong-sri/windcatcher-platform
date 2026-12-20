"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import L from "leaflet";
import type { LatLng } from "@/lib/sitePolygon";
import type { Location } from "@/lib/types";
import { addSatellite } from "./satelliteLayer";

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

/** Satellite map for placing the site pin or drawing the site outline. */
export function PinMap({
  location,
  onLocationChange,
  corners,
  onAddCorner,
  turbines,
  onFail,
}: {
  location: Location | null;
  onLocationChange: (loc: Location) => void;
  /** Outline being drawn. Leave out to place a pin instead. */
  corners?: LatLng[];
  onAddCorner?: (corner: LatLng) => void;
  turbines?: LatLng[];
  /** Called when the imagery can't be loaded. */
  onFail: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const pins = useRef<L.LayerGroup | null>(null);

  // The map repeats sideways, so a click can land beyond 180 degrees.
  const drawing = corners !== undefined;
  const place = useEffectEvent((at: L.LatLng) => {
    const { lat, lng } = at.wrap();
    onLocationChange({ lat: round(lat, 5), lon: round(lng, 5) });
  });
  const click = useEffectEvent((at: L.LatLng) => {
    if (!drawing) return place(at);
    const { lat, lng } = at.wrap();
    onAddCorner?.({ lat: round(lat, 6), lng: round(lng, 6) });
  });
  const fail = useEffectEvent(onFail);
  const start = useEffectEvent((): [L.LatLngExpression, number] =>
    location ? [[location.lat, location.lon], 8] : [[55.52, 7.9], 3],
  );

  useEffect(() => {
    const m = L.map(box.current!).setView(...start());
    map.current = m;
    pins.current = L.layerGroup().addTo(m);
    m.on("click", (e) => click(e.latlng));
    const removeTiles = addSatellite(m, () => fail());
    return () => {
      removeTiles();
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
    for (const t of turbines ?? []) L.circleMarker(t, { radius: 4, weight: 1.5, color: "#0e6e66", fillColor: "#eafbfa", fillOpacity: 1, interactive: false }).addTo(group);
    if (corners) {
      const line = { color: "#1ca89c", weight: 2, interactive: false };
      if (corners.length === 2) L.polyline(corners, line).addTo(group);
      if (corners.length >= 3) L.polygon(corners, { ...line, fillOpacity: 0.15 }).addTo(group);
      for (const c of corners) L.circleMarker(c, { radius: 4, color: "#1E5690", fillOpacity: 1, interactive: false }).addTo(group);
      return;
    }
    if (lat === undefined || lon === undefined) return;
    const pin = L.marker([lat, lon], { icon: markerIcon, draggable: true, alt: "Site location" }).addTo(group);
    pin.on("dragend", () => place(pin.getLatLng()));
  }, [lat, lon, corners, turbines]);

  useEffect(() => {
    const m = map.current;
    if (m && !drawing && lat !== undefined && lon !== undefined) m.setView([lat, lon], m.getZoom() < 6 ? 8 : m.getZoom());
  }, [lat, lon, drawing]);

  useEffect(() => {
    const m = map.current;
    if (!m || !corners?.length) return;
    // Typed corners can be anywhere; clicked ones are already in view.
    const all = L.latLngBounds(corners);
    if (!m.getBounds().contains(all)) m.fitBounds(all, { maxZoom: 15, padding: [30, 30] });
  }, [corners]);

  useEffect(() => {
    const m = map.current;
    if (!m || !turbines?.length) return;
    // Zoom in on a farm too small to see.
    const farm = L.latLngBounds(turbines);
    const size = m.latLngToContainerPoint(farm.getNorthWest()).distanceTo(m.latLngToContainerPoint(farm.getSouthEast()));
    if (size < 40) m.fitBounds(farm, { maxZoom: 14, padding: [60, 60] });
  }, [turbines]);

  return <div ref={box} className="h-full w-full" />;
}
