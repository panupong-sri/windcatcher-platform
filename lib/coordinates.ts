export type LatLng = { lat: number; lng: number };

export type Parsed<T> = { value: T; error?: undefined } | { value?: undefined; error: string };

/** Reads "13.7563, 100.5018", the form Google Maps copies. */
export function parsePoint(text: string): Parsed<LatLng> {
  const clean = text.trim().replace(/^[([]|[)\]]$/g, "").replace(/[−–]/g, "-");
  const match = clean.match(/^([+-]?\d+(?:\.\d+)?)°?(?:\s*[,;]\s*|\s+)([+-]?\d+(?:\.\d+)?)°?$/);
  if (!match) return { error: "Enter latitude, then longitude, as decimal numbers. For example: 13.7563, 100.5018" };
  const [lat, lng] = [Number(match[1]), Number(match[2])];
  if (Math.abs(lat) > 90 && Math.abs(lng) <= 90) return { error: "Latitude comes first. These two numbers look swapped." };
  if (Math.abs(lat) > 90) return { error: "Latitude must be between -90 and 90." };
  if (Math.abs(lng) > 180) return { error: "Longitude must be between -180 and 180." };
  return { value: { lat, lng } };
}
