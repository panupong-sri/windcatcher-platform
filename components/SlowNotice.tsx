"use client";

import { useEffect, useState } from "react";

/** Shown next to a running calculation once it has taken suspiciously long.
 * Mount it only while the request is pending. */
export function SlowNotice({ afterMs = 6000 }: { afterMs?: number }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShow(true), afterMs);
    return () => clearTimeout(t);
  }, [afterMs]);
  if (!show) return null;
  return (
    <p role="status" className="border border-dashed border-paper-200 bg-paper-50 p-3 text-xs text-ink-600">
      Still working. Fetching years of hourly wind data can take up to a minute.
    </p>
  );
}
