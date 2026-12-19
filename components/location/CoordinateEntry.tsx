"use client";

import { useState } from "react";
import { parsePoint } from "@/lib/coordinates";
import type { Location } from "@/lib/types";

/** Sets the site by typing, for anyone who looked it up elsewhere. */
export function CoordinateEntry({ label, onLocation }: { label: string; onLocation: (loc: Location) => void }) {
  const [text, setText] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  function apply(e: React.FormEvent) {
    e.preventDefault();
    const { value, error } = parsePoint(text);
    if (value === undefined) return setMessage({ ok: false, text: error });
    onLocation({ lat: Number(value.lat.toFixed(5)), lon: Number(value.lng.toFixed(5)) });
    setMessage({ ok: true, text: "Location set." });
  }

  return (
    <form onSubmit={apply} className="border border-paper-200 bg-paper-50 p-3">
      <label htmlFor="coordinates" className="text-xs font-medium text-ink-900">
        {label}
      </label>
      <div className="mt-1.5 flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1 basis-56">
          <input
            id="coordinates"
            type="text"
            autoComplete="off"
            placeholder="55.5200, 7.9000"
            value={text}
            aria-invalid={message?.ok === false}
            aria-describedby="coordinates-help coordinates-message"
            onChange={(e) => {
              setText(e.target.value);
              setMessage(null);
            }}
            className="w-full border border-paper-200 bg-paper-0 px-3 py-2 font-mono text-sm text-ink-900 focus-visible:outline-2 focus-visible:outline-blueprint-600"
          />
        </div>
        <button type="submit" className="border border-wind-500 bg-wind-50 px-4 py-2 text-sm text-wind-700 hover:bg-wind-100">
          Set location
        </button>
      </div>
      <p id="coordinates-help" className="mt-1.5 text-xs text-ink-600">
        Latitude first. In Google Maps, right-click the place and click the coordinates at the top to copy them.
      </p>
      <p id="coordinates-message" aria-live="polite" className={message?.ok ? "mt-1 text-xs text-ink-900" : "mt-1 text-xs text-negative"}>
        {message?.text}
      </p>
    </form>
  );
}
