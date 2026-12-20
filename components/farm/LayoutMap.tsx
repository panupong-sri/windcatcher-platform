"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import L from "leaflet";
import { addSatellite } from "@/components/location/satelliteLayer";
import { CIRCUIT_COLORS, type CablePlan } from "@/lib/cables";
import { between, distanceText, metresText, neighbours, toEdge, tooClose } from "@/lib/distances";
import { HAS_SATELLITE } from "@/lib/satellite";
import { inside, toLatLng, toMetres } from "@/lib/sitePolygon";
import type { LayoutPoint, Location } from "@/lib/types";

const RED = "#b3462f";
const TEAL = "#0e6e66";
const BLUE = "#1E5690";
/** Where a farm without a site is drawn. Only distances matter then. */
const NOWHERE: Location = { lat: 0, lon: 0 };

export type MapTool = "select" | "add" | "remove" | "grid";
/** Markers that belong to the cables. */
type Post = "substation" | "grid";

type Line = { from: LayoutPoint; to: LayoutPoint; metres: number; text: string; color: string; /** Where the label goes. */ label: "middle" | "end"; /** Already drawn as part of the outline. */ drawn?: boolean };

/** What to measure: the picked turbine to all others, or every turbine to its neighbours. Shortest first. */
function measured(layout: LayoutPoint[], diameterM: number, boundary: LayoutPoint[] | undefined, picked: number | null): Line[] {
  const line = (a: number, b: number, metres: number): Line => ({
    from: layout[a], to: layout[b], metres, text: distanceText(metres, diameterM), color: tooClose(metres, diameterM) ? RED : TEAL, label: picked === null ? "middle" : "end",
  });
  const short = (a: Line, b: Line) => a.metres - b.metres;
  const sides = (boundary ?? []).map((from, i, all): Line => {
    const to = all[(i + 1) % all.length];
    const metres = between(from, to);
    return { from, to, metres, text: metresText(metres), color: BLUE, label: "middle", drawn: true };
  });
  if (picked === null) return [...neighbours(layout).map(({ a, b, metres }) => line(a, b, metres)).sort(short), ...sides];
  const p = layout[picked];
  const others = layout.flatMap((q, i) => (i === picked ? [] : [line(picked, i, between(p, q))])).sort(short);
  if (!boundary) return others;
  const { metres, at } = toEdge(p, boundary);
  return [{ from: p, to: at, metres, text: `Edge: ${distanceText(metres, diameterM)}`, color: inside(p, boundary) ? BLUE : RED, label: "end" }, ...others, ...sides];
}

/** Satellite map for placing turbines and measuring between them. Without a
 * site or pictures it is the same map on a plain background. */
export function LayoutMap({
  layout, diameterM, boundary, location, tool, flagged, measuring, picked, cables, gridName, onMove, onAdd, onRemove, onPick, onHidden, onSubstation, onGrid,
}: {
  layout: LayoutPoint[];
  diameterM: number;
  boundary?: LayoutPoint[];
  location: Location | null;
  tool: MapTool;
  /** Turbines to show in red. */
  flagged: boolean[];
  measuring: boolean;
  picked: number | null;
  /** The route to draw, or null to leave it out. */
  cables: CablePlan | null;
  /** What the far end of the link is called. */
  gridName: string;
  /** `done` is false while the marker is being dragged. */
  onSubstation: (to: LayoutPoint, done: boolean) => void;
  onGrid: (to: LayoutPoint, done: boolean) => void;
  onMove: (id: number, to: LayoutPoint) => void;
  onAdd: (at: LayoutPoint) => void;
  onRemove: (id: number) => void;
  onPick: (id: number | null) => void;
  /** How many distances have no room for their label. */
  onHidden: (count: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const shapes = useRef<L.LayerGroup | null>(null);
  const handles = useRef<L.Marker[]>([]);
  const posts = useRef<Partial<Record<Post, L.Marker>>>({});
  const dragging = useRef<number | Post | null>(null);
  /** Set when the next layout comes from a click on this map. */
  const byHand = useRef(false);
  const [failed, setFailed] = useState(false);
  const pin = location ?? NOWHERE;
  const satellite = HAS_SATELLITE && location !== null && !failed;

  const metresAt = (at: L.LatLng): LayoutPoint => toMetres([{ lat: at.lat, lng: at.lng }], pin)[0];
  const whole = () => L.latLngBounds(toLatLng([...layout, ...(boundary ?? [])], pin)).pad(0.05);
  // The substation and grid point can be so far off that the farm would shrink to a dot.
  const route = cables ? [...layout, cables.substation, ...(cables.grid ? [cables.grid] : [])] : null;

  const showAll = useEffectEvent(() => {
    if (layout.length || boundary) map.current?.fitBounds(whole(), { padding: [34, 34], maxZoom: 17, animate: false });
    else map.current?.setView([pin.lat, pin.lon], 14, { animate: false });
  });
  /** A new design may be elsewhere or far smaller. Edits by hand leave the view alone. */
  const follow = useEffectEvent(() => {
    const m = map.current!;
    const own = byHand.current || dragging.current !== null;
    byHand.current = false;
    if (own || !layout.length) return;
    const all = whole();
    const size = m.latLngToContainerPoint(all.getNorthWest()).distanceTo(m.latLngToContainerPoint(all.getSouthEast()));
    if (!m.getBounds().contains(L.latLngBounds(toLatLng(layout, pin))) || size < m.getSize().y * 0.6) showAll();
  });

  const remove = (i: number) => {
    byHand.current = true;
    onRemove(i);
  };
  const move = useEffectEvent((i: number, to: L.LatLng) => onMove(i, metresAt(to)));
  const press = useEffectEvent((i: number) => {
    if (tool === "remove") remove(i);
    else if (tool === "select" && measuring) onPick(picked === i ? null : i);
  });
  const movePost = useEffectEvent((post: Post, to: L.LatLng, done: boolean) => (post === "grid" ? onGrid : onSubstation)(metresAt(to), done));
  const pressTwice = useEffectEvent((i: number) => tool === "select" && remove(i));
  const draw = useEffectEvent(() => {
    const m = map.current!;
    const group = shapes.current!;
    group.clearLayers();
    const at = (p: LayoutPoint) => toLatLng([p], pin)[0];
    const px = (p: LayoutPoint) => m.latLngToContainerPoint(at(p));
    if (boundary) L.polygon(toLatLng(boundary, pin), { color: "#1ca89c", weight: 2, fillOpacity: 0.12, interactive: false }).addTo(group);

    const numbers: { at: L.LatLng; text: string; color: string }[] = [];
    if (cables) {
      const cased = (ends: L.LatLngExpression[], color: string, dashArray?: string) => {
        L.polyline(ends, { color: "#fff", weight: 5, opacity: measuring ? 0.35 : 0.85, interactive: false }).addTo(group);
        L.polyline(ends, { color, weight: 2.5, opacity: measuring ? 0.6 : 1, dashArray, interactive: false }).addTo(group);
      };
      if (cables.grid) cased([at(cables.substation), at(cables.grid)], "#17202b", "7 6");
      cables.circuits.forEach(({ spans }, i) => {
        const color = CIRCUIT_COLORS[i % CIRCUIT_COLORS.length];
        for (const { a, b } of spans) cased([at(cables.layout[a]), at(b === null ? cables.substation : cables.layout[b])], color);
        const home = [at(cables.substation), at(cables.layout[spans[0].a])];
        // Not where the turbines cover it.
        if (m.latLngToContainerPoint(home[0]).distanceTo(m.latLngToContainerPoint(home[1])) > 44)
          numbers.push({ at: m.containerPointToLatLng(m.latLngToContainerPoint(home[0]).add(m.latLngToContainerPoint(home[1])).divideBy(2)), text: String(i + 1), color });
      });
    }

    const taken: L.Bounds[] = layout.map((p) => L.bounds(px(p).subtract([7, 19]), px(p).add([7, 7])));
    let hidden = 0;
    const labels: L.Marker[] = [];
    for (const { from, to, text, color, label, drawn } of measuring ? measured(layout, diameterM, boundary, picked) : []) {
      const ends = [at(from), at(to)];
      if (!drawn) {
        L.polyline(ends, { color: "#fff", weight: 4, opacity: 0.75, interactive: false }).addTo(group);
        L.polyline(ends, { color, weight: 1.75, interactive: false }).addTo(group);
      }
      const [a, b] = [px(from), px(to)];
      const length = a.distanceTo(b) || 1;
      const side = L.point((a.y - b.y) / length, (b.x - a.x) / length);
      // On one line if there is room, else the metres above the diameters.
      const [metres, rest] = text.split(/ (?=\()/);
      const free = [[text], ...(rest ? [[metres, rest]] : [])]
        .flatMap((rows) => {
          const half = L.point(Math.max(...rows.map((r) => r.length)) * 3.2 + 5, rows.length * 7 + 2);
          // On the line, or beside it. Lines from one turbine share their middle, so those are labelled at the far end.
          const beside = side.multiplyBy(Math.abs(side.x) * half.x + Math.abs(side.y) * half.y + 4);
          const middle = a.add(b).divideBy(2);
          const at = label === "middle" ? [middle, middle.add(beside), middle.subtract(beside)] : [b.add([0, 9 + half.y]), b.add([half.x + 11, 0]), b.subtract([half.x + 11, 0])];
          return at.map((centre) => ({ rows, centre, area: L.bounds(centre.subtract(half), centre.add(half)) }));
        })
        .filter(({ area }) => !taken.some((t) => t.intersects(area)));
      const view = L.bounds([0, 0], m.getSize());
      const spot = free.find(({ area }) => view.contains(area)) ?? free[0];
      if (!spot) {
        hidden += 1;
        continue;
      }
      taken.push(spot.area);
      const html = `<span class="distance-label" style="color:${color}">${spot.rows.join("<br>")}</span>`;
      labels.push(L.marker(m.containerPointToLatLng(spot.centre), { icon: L.divIcon({ className: "", iconSize: [0, 0], html }), interactive: false, keyboard: false }));
    }
    layout.forEach((p, i) => {
      const color = flagged[i] ? RED : TEAL;
      L.circle(at(p), { radius: diameterM / 2, color, weight: picked === i ? 3 : 1.5, fillColor: flagged[i] ? "#f3c9bf" : "#c9f3ef", fillOpacity: 0.55, interactive: false }).addTo(group);
      L.circleMarker(at(p), { radius: 4.5, color: "#fff", weight: 1.5, fillColor: color, fillOpacity: 1, interactive: false }).addTo(group);
    });
    if (!measuring)
      for (const { at: centre, text, color } of numbers)
        L.marker(centre, { icon: L.divIcon({ className: "", iconSize: [0, 0], html: `<span class="circuit-label" style="border-color:${color}">${text}</span>` }), interactive: false, keyboard: false }).addTo(group);
    labels.forEach((l) => l.addTo(group));
    onHidden(hidden);

    for (const post of ["substation", "grid"] as const) {
      const spot = cables?.[post];
      const marker = posts.current[post];
      if (!spot) {
        marker?.remove();
        delete posts.current[post];
      } else if (!marker) {
        posts.current[post] = L.marker(at(spot), {
          icon: L.divIcon({ className: `post-handle post-${post}`, iconSize: [34, 34], html: "<span></span>" }),
          draggable: true,
          alt: post === "grid" ? gridName : "Substation",
          title: post === "grid" ? gridName : "Substation",
          zIndexOffset: 2000,
        })
          .on("dragstart", () => (dragging.current = post))
          .on("drag", (e) => movePost(post, (e.target as L.Marker).getLatLng(), false))
          .on("dragend", (e) => {
            dragging.current = null;
            movePost(post, (e.target as L.Marker).getLatLng(), true);
          })
          .addTo(m);
      } else if (dragging.current !== post) marker.setLatLng(at(spot));
    }

    // Keep the marker under the finger: replacing it would end the drag.
    if (handles.current.length !== layout.length) {
      handles.current.forEach((h) => h.remove());
      handles.current = layout.map((p, i) =>
        L.marker(at(p), {
          icon: L.divIcon({ className: "turbine-handle", iconSize: [34, 34], html: `<span>${i}</span>` }),
          draggable: true,
          alt: `Turbine ${i}`,
          zIndexOffset: 1000,
        })
          .on("dragstart", () => (dragging.current = i))
          .on("drag", (e) => move(i, (e.target as L.Marker).getLatLng()))
          .on("dragend", () => (dragging.current = null))
          .on("click", () => press(i))
          .on("dblclick", () => pressTwice(i))
          .addTo(m),
      );
    }
    handles.current.forEach((h, i) => {
      if (dragging.current !== i) h.setLatLng(at(layout[i]));
      if (tool === "select") h.dragging?.enable();
      else h.dragging?.disable();
    });
  });
  const ground = useEffectEvent((at: L.LatLng) => {
    if (tool === "grid") return onGrid(metresAt(at), true);
    if (tool !== "add") return onPick(null);
    byHand.current = true;
    onAdd(metresAt(at));
  });

  useEffect(() => {
    const m = L.map(box.current!, { doubleClickZoom: false, maxZoom: 21, zoomSnap: 0.25 }).setView([0, 0], 14);
    map.current = m;
    shapes.current = L.layerGroup().addTo(m);
    L.control.scale({ imperial: false, position: "bottomright" }).addTo(m);
    m.on("click", (e) => ground(e.latlng));
    m.on("zoomend resize", () => draw());
    showAll();
    return () => {
      m.remove();
      map.current = null;
      handles.current = [];
      posts.current = {};
    };
  }, []);

  useEffect(() => {
    if (satellite) return addSatellite(map.current!, () => setFailed(true));
  }, [satellite]);

  const { lat, lon } = pin;
  useEffect(() => showAll(), [lat, lon, boundary]);
  useEffect(() => {
    follow();
    draw();
  }, [layout, diameterM, boundary, lat, lon, tool, measuring, picked, cables]);

  return (
    <div className="relative isolate border border-paper-200">
      <div ref={box} className={tool === "add" || tool === "grid" ? "layout-map layout-map-add h-[26rem] w-full" : "layout-map h-[26rem] w-full"} />
      <div className="absolute top-2.5 right-2.5 z-[1000] flex flex-wrap justify-end gap-1.5 pl-14">
        <ViewButton text="Show whole farm" onClick={() => layout.length && map.current?.fitBounds(whole(), { padding: [34, 34], maxZoom: 17 })} />
        {route && <ViewButton text="Show whole route" onClick={() => map.current?.fitBounds(L.latLngBounds(toLatLng(route, pin)), { padding: [34, 34], maxZoom: 17 })} />}
      </div>
      {failed && <p role="status" className="absolute bottom-0 left-0 max-w-[75%] z-[1000] bg-white/90 px-3 py-1.5 text-xs text-ink-600">The satellite picture isn&apos;t available right now. Distances and the outline are still right.</p>}
    </div>
  );
}

function ViewButton({ text, onClick }: { text: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="border border-paper-200 bg-white px-2 py-1 text-xs text-ink-700 hover:bg-paper-50">
      {text}
    </button>
  );
}
