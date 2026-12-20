"use client";

import { useState } from "react";
import { MapPin } from "lucide-react";
import { PinMap } from "@/components/location";
import { CoordinateEntry } from "@/components/location/CoordinateEntry";
import { AnnotationLabel } from "@/components/ui/blueprint";
import { HAS_SATELLITE } from "@/lib/satellite";
import { useWindCatcherStore } from "@/lib/store";
import { cn } from "@/lib/utils";

/** Map and coordinate box shared by the Single Turbine and Wind Farm Design pages. */
export function SiteSelector({ mapClassName = "h-80" }: { mapClassName?: string }) {
  const { location, setLocation } = useWindCatcherStore();
  const [failed, setFailed] = useState(false);
  const map = HAS_SATELLITE && !failed;

  return (
    <div>
      <AnnotationLabel className="mb-2 flex items-center gap-1.5">
        <MapPin className="h-3 w-3" />
        {location
          ? `LAT ${location.lat.toFixed(4)} / LON ${location.lon.toFixed(4)}`
          : map
            ? "Click the map to place the site pin"
            : "No location yet"}
      </AnnotationLabel>
      {map ? (
        <div className={cn("isolate border border-paper-200", mapClassName)}>
          <PinMap location={location} onLocationChange={setLocation} onFail={() => setFailed(true)} />
        </div>
      ) : (
        <p role="status" className="border border-paper-200 bg-paper-50 px-4 py-6 text-sm text-ink-600">
          {failed
            ? "The satellite map isn't available right now. It may have reached its monthly limit. You can still enter coordinates below."
            : "The satellite map isn't set up on this site. Enter coordinates below instead."}
        </p>
      )}
      <div className="mt-3">
        <CoordinateEntry label={`${map ? "Or enter" : "Enter"} the coordinates`} onLocation={setLocation} />
      </div>
    </div>
  );
}
