/** The drawn site: area, centre, and corners in metres from the pin. */
import type { LayoutPoint, Location } from "./types";

export type LatLng = { lat: number; lng: number };

const EARTH_M = 6378137;
const RAD = Math.PI / 180;

/** Centre the wind is taken at: the mean of the corners. */
export function centre(points: LatLng[]): Location {
  const mean = (key: keyof LatLng) => points.reduce((s, p) => s + p[key], 0) / points.length;
  return { lat: Number(mean("lat").toFixed(5)), lon: Number(mean("lng").toFixed(5)) };
}

/** East and north of the pin, m. Flat-map distances, good to well under 1% at this size. */
export function toMetres(points: LatLng[], pin: Location): LayoutPoint[] {
  const east = EARTH_M * RAD * Math.cos(pin.lat * RAD);
  return points.map((p) => ({ x: Math.round((p.lng - pin.lon) * east), y: Math.round((p.lat - pin.lat) * EARTH_M * RAD) }));
}

export function toLatLng(points: LayoutPoint[], pin: Location): LatLng[] {
  const east = EARTH_M * RAD * Math.cos(pin.lat * RAD);
  return points.map((p) => ({ lat: pin.lat + p.y / (EARTH_M * RAD), lng: pin.lon + p.x / east }));
}

export function areaM2(points: LatLng[]): number {
  if (points.length < 3) return 0;
  const m = toMetres(points, centre(points));
  return Math.abs(m.reduce((s, p, i) => s + p.x * m[(i + 1) % m.length].y - m[(i + 1) % m.length].x * p.y, 0)) / 2;
}

/** Whether a point is inside the outline, both in metres. */
export function inside(p: LayoutPoint, outline: LayoutPoint[]): boolean {
  return outline.reduce((within, a, i) => {
    const b = outline[(i + 1) % outline.length];
    return a.y > p.y !== b.y > p.y && p.x < a.x + ((p.y - a.y) * (b.x - a.x)) / (b.y - a.y) ? !within : within;
  }, false);
}

export function crossesItself(points: LatLng[]): boolean {
  const n = points.length;
  const side = (a: LatLng, b: LatLng, c: LatLng) => (b.lng - a.lng) * (c.lat - a.lat) - (b.lat - a.lat) * (c.lng - a.lng);
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue; // neighbours share a corner
      const [a, b, c, d] = [points[i], points[i + 1], points[j], points[(j + 1) % n]];
      if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return true;
    }
  }
  return false;
}
