"use client";

import { useMemo, useState } from "react";
import { Eraser, MapPin, Pentagon, Undo2 } from "lucide-react";
import { PinMap } from "@/components/location";
import { CoordinateEntry } from "@/components/location/CoordinateEntry";
import { AnnotationLabel } from "@/components/ui/blueprint";
import { outlineProblem } from "@/lib/coordinates";
import { HAS_SATELLITE } from "@/lib/satellite";
import { areaM2, toLatLng } from "@/lib/sitePolygon";
import { useWindCatcherStore, type SiteMode } from "@/lib/store";
import type { LayoutPoint } from "@/lib/types";
import { cn } from "@/lib/utils";

const MODES: { key: SiteMode; label: string; icon: typeof MapPin }[] = [
  { key: "point", label: "Single point", icon: MapPin },
  { key: "polygon", label: "Polygon", icon: Pentagon },
];

/** Map and coordinate box shared by the Single Turbine and Wind Farm Design
 * pages. Only the farm page can draw its land. */
export function SiteSelector({ mapClassName = "h-80", land = false, turbines }: { mapClassName?: string; land?: boolean; turbines?: LayoutPoint[] }) {
  const { location, setLocation, siteMode, setSiteMode, corners, setCorners } = useWindCatcherStore();
  const [failed, setFailed] = useState(false);
  const map = HAS_SATELLITE && !failed;
  const drawing = land && siteMode === "polygon";
  const onMap = useMemo(() => (turbines && location ? toLatLng(turbines, location) : undefined), [turbines, location]);

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        {land && (
          <div role="group" aria-label="How to give the land" className="flex gap-1.5">
            {MODES.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                aria-pressed={siteMode === key}
                onClick={() => siteMode !== key && setSiteMode(key)}
                className={cn(
                  "flex items-center gap-1.5 border px-3 py-1.5 text-xs",
                  siteMode === key ? "border-wind-500 bg-wind-50 text-wind-700" : "border-paper-200 text-ink-600",
                )}
              >
                <Icon className="h-3.5 w-3.5" /> {label}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] tracking-wide uppercase">
          {drawing && corners.length > 0 && (
            <>
              <button type="button" onClick={() => setCorners(corners.slice(0, -1))} className="flex items-center gap-1 text-ink-600 hover:text-blueprint-600">
                <Undo2 className="h-3 w-3" /> Undo
              </button>
              <button type="button" onClick={() => setCorners([])} className="flex items-center gap-1 text-ink-600 hover:text-negative">
                <Eraser className="h-3 w-3" /> Clear
              </button>
            </>
          )}
          <AnnotationLabel className="flex items-center gap-1.5">
            <MapPin className="h-3 w-3" />
            {location && !(drawing && corners.length < 3)
              ? `LAT ${location.lat.toFixed(4)} / LON ${location.lon.toFixed(4)}`
              : map && !drawing
                ? "Click the map to place the site pin"
                : "No location yet"}
          </AnnotationLabel>
        </div>
      </div>
      {map ? (
        <div className={cn("isolate border border-paper-200", mapClassName)}>
          <PinMap
            location={location}
            onLocationChange={setLocation}
            corners={drawing ? corners : undefined}
            onAddCorner={(c) => setCorners([...corners, c])}
            turbines={onMap}
            onFail={() => setFailed(true)}
          />
        </div>
      ) : (
        <p role="status" className="border border-paper-200 bg-paper-50 px-4 py-6 text-sm text-ink-600">
          {failed
            ? "The satellite map isn't available right now. It may have reached its monthly limit. You can still enter coordinates below."
            : "The satellite map isn't set up on this site. Enter coordinates below instead."}
        </p>
      )}
      {drawing && <OutlineStatus map={map} />}
      <div className="mt-3">
        <CoordinateEntry
          key={drawing ? "outline" : "pin"}
          label={`${map ? "Or enter" : "Enter"} the ${drawing ? "corners" : "coordinates"}`}
          onLocation={setLocation}
          onOutline={drawing ? setCorners : undefined}
        />
      </div>
    </div>
  );
}

function OutlineStatus({ map }: { map: boolean }) {
  const corners = useWindCatcherStore((s) => s.corners);
  const missing = 3 - corners.length;
  if (missing > 0)
    return map ? (
      <p className="mt-1.5 text-xs text-ink-600">{`Click the corners of your land in order. ${missing} more ${missing > 1 ? "corners" : "corner"} needed.`}</p>
    ) : null;
  const problem = outlineProblem(corners);
  return problem ? (
    <p role="alert" className="mt-1.5 text-xs text-negative">
      {problem}
    </p>
  ) : (
    <p className="mt-1.5 text-xs text-ink-600">{`Site area ${(areaM2(corners) / 1e6).toFixed(2)} km². The wind is taken at the centre of the site.`}</p>
  );
}
