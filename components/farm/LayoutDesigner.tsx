"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Cable, Grid3x3, Minus, Move, Plus, Ruler, Trash2 } from "lucide-react";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { generateGrid, type GridParams } from "@/lib/layoutGrid";
import { between, distanceText, MIN_SPACING_D, toEdge, tooClose } from "@/lib/distances";
import { inside } from "@/lib/sitePolygon";
import type { CableChoice } from "@/lib/cables";
import { useWindCatcherStore } from "@/lib/store";
import { useCables } from "@/lib/useCables";
import type { LayoutPoint, Location } from "@/lib/types";
import { CablePanel } from "./CablePanel";
import type { MapTool } from "./LayoutMap";

/** Leaflet needs `window`, so the map never renders on the server. */
const LayoutMap = dynamic(() => import("./LayoutMap").then((m) => m.LayoutMap), {
  ssr: false,
  loading: () => <div className="h-[26rem] border border-paper-200 bg-paper-50" />,
});

export const MAX_TURBINES = 60;

const TOOLS = [
  { key: "select", label: "Drag turbines", icon: Move },
  { key: "add", label: "Add", icon: Plus },
  { key: "remove", label: "Remove", icon: Minus },
] as const;

/** The nearest turbine and the site edge, in words. */
function pickedText(layout: LayoutPoint[], picked: number, diameterM: number, boundary?: LayoutPoint[]): string {
  const p = layout[picked];
  const others = layout.map((q, i) => ({ i, metres: between(p, q) })).filter(({ i }) => i !== picked);
  const near = others.length ? others.reduce((a, b) => (b.metres < a.metres ? b : a)) : null;
  const edge = boundary && distanceText(toEdge(p, boundary).metres, diameterM);
  return [
    near ? `Turbine ${picked} is nearest to turbine ${near.i}, ${distanceText(near.metres, diameterM)} away.` : `Turbine ${picked} stands alone.`,
    edge && (inside(p, boundary) ? `It is ${edge} from the edge of the site.` : `It is outside the site, by ${edge}.`),
    "Click it again to go back.",
  ].filter(Boolean).join(" ");
}

export function LayoutDesigner({
  layout,
  onLayoutChange,
  gridParams,
  onGridParamsChange,
  diameterM,
  boundary,
  location,
  showGrid = true,
}: {
  layout: LayoutPoint[];
  onLayoutChange: (layout: LayoutPoint[]) => void;
  gridParams: GridParams;
  onGridParamsChange: (params: GridParams) => void;
  diameterM: number;
  /** Corners of the drawn site, in metres from the pin. */
  boundary?: LayoutPoint[];
  /** The pin. Without it the layout is drawn on a plain background. */
  location: Location | null;
  /** Offer the grid generator. Off when the optimizer has placed the turbines. */
  showGrid?: boolean;
}) {
  const [tool, setTool] = useState<MapTool>("select");
  const [showCables, setShowCables] = useState(true);
  // Where a cable marker is while it is dragged. Saved when it is let go.
  const [moving, setMoving] = useState<Partial<CableChoice> | null>(null);
  const cables = useCables(moving);
  const { setCables, goal } = useWindCatcherStore();
  const atSea = goal.depthM != null;
  const place = (choice: Partial<CableChoice>, done: boolean) => {
    setMoving(done ? null : choice);
    if (done) setCables(choice);
  };
  const [measuring, setMeasuring] = useState(false);
  const [pick, setPick] = useState<number | null>(null);
  const [hidden, setHidden] = useState(0);
  const picked = measuring && tool === "select" && pick !== null && pick < layout.length ? pick : null;

  const outside = layout.map((p) => boundary !== undefined && !inside(p, boundary));
  const close = layout.map((p, i) => layout.some((q, j) => i !== j && tooClose(between(p, q), diameterM)));
  const warnings = [
    { n: outside.filter(Boolean).length, text: "outside the drawn site" },
    { n: close.filter(Boolean).length, text: `closer than ${MIN_SPACING_D} rotor diameters to another` },
  ].filter((w) => w.n > 0);

  function handleDelete(id: number) {
    setPick(null);
    onLayoutChange(layout.filter((_, i) => i !== id));
  }

  function applyGrid() {
    onLayoutChange(generateGrid(gridParams, diameterM));
  }

  const gridFields: { key: keyof GridParams; label: string; step: string }[] = [
    { key: "rows", label: "Rows", step: "1" },
    { key: "cols", label: "Columns", step: "1" },
    { key: "rowSpacingD", label: "Row spacing (×D)", step: "0.5" },
    { key: "colSpacingD", label: "Column spacing (×D)", step: "0.5" },
    { key: "staggerD", label: "Row stagger (×D)", step: "0.5" },
    { key: "rotationDeg", label: "Rotation (deg)", step: "5" },
  ];

  return (
    <AnnotatedCard accent="wind" className="space-y-4">
      <AnnotationLabel className="flex items-center gap-1.5">
        <Grid3x3 className="h-3 w-3" />
        Wind farm layout — {layout.length} turbine{layout.length === 1 ? "" : "s"}
        {layout.length >= MAX_TURBINES && <span className="text-negative"> (max {MAX_TURBINES})</span>}
      </AnnotationLabel>

      {showGrid && (
        <>
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
            {gridFields.map((f) => (
              <div key={f.key}>
                <Label className="mb-1 text-[11px] font-normal">{f.label}</Label>
                <Input
                  type="number"
                  step={f.step}
                  value={gridParams[f.key]}
                  onChange={(e) => onGridParamsChange({ ...gridParams, [f.key]: Number(e.target.value) })}
                  className="h-8 text-xs"
                />
              </div>
            ))}
          </div>
          <div className="flex items-center gap-2 max-sm:flex-col max-sm:items-start">
            <Button type="button" size="sm" variant="outline" onClick={applyGrid}>
              Generate grid
            </Button>
            <span className="text-xs text-ink-500">
              Spacing is relative to rotor diameter (D = {diameterM.toFixed(0)} m) — a common rule of thumb is 5–9D downwind, 3–5D crosswind.
            </span>
          </div>
        </>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        {TOOLS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            aria-pressed={tool === key}
            onClick={() => setTool(key)}
            className={cn(
              "flex items-center gap-1 border px-2 py-1 text-xs",
              tool === key ? "border-wind-500 bg-wind-50 text-wind-700" : "border-paper-200 text-ink-600"
            )}
          >
            <Icon className="h-3 w-3" /> {label}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={measuring}
          onClick={() => setMeasuring(!measuring)}
          className={cn(
            "flex items-center gap-1 border px-2 py-1 text-xs sm:ml-3",
            measuring ? "border-blueprint-600 bg-blueprint-50 text-blueprint-600" : "border-paper-200 text-ink-600"
          )}
        >
          <Ruler className="h-3 w-3" /> {`Distances ${measuring ? "on" : "off"}`}
        </button>
        <button
          type="button"
          aria-pressed={showCables}
          onClick={() => {
            setShowCables(!showCables);
            if (tool === "grid") setTool("select");
          }}
          className={cn(
            "flex items-center gap-1 border px-2 py-1 text-xs",
            showCables ? "border-blueprint-600 bg-blueprint-50 text-blueprint-600" : "border-paper-200 text-ink-600"
          )}
        >
          <Cable className="h-3 w-3" /> {`Cables ${showCables ? "on" : "off"}`}
        </button>
        <button
          type="button"
          onClick={() => onLayoutChange([])}
          className="ml-auto flex items-center gap-1 text-xs text-ink-600 hover:text-negative"
        >
          <Trash2 className="h-3 w-3" /> Clear all
        </button>
      </div>

      <LayoutMap
        layout={layout}
        diameterM={diameterM}
        boundary={boundary}
        location={location}
        tool={tool}
        flagged={layout.map((_, i) => outside[i] || close[i])}
        measuring={measuring}
        picked={picked}
        cables={showCables ? cables : null}
        gridName={atSea && cables?.exports ? "Landing point of the export cable" : "Grid connection"}
        onSubstation={(substation, done) => place({ substation }, done)}
        onGrid={(at, done) => {
          place({ grid: { at } }, done);
          if (done) setTool("select");
        }}
        onMove={(id, to) => onLayoutChange(layout.map((p, i) => (i === id ? to : p)))}
        onAdd={(at) => layout.length < MAX_TURBINES && onLayoutChange([...layout, at])}
        onRemove={handleDelete}
        onPick={setPick}
        onHidden={setHidden}
      />
      {measuring && layout.length > 0 && (
        <p role="status" className="text-xs text-ink-700">
          {picked === null ? (layout.length > 1 ? "Distances between neighbouring turbines, centre to centre. Click a turbine to measure from it." : "Add another turbine to measure between them.") : pickedText(layout, picked, diameterM, boundary)}
          {hidden > 0 && ` ${hidden} ${hidden === 1 ? "distance has" : "distances have"} no room at this zoom. Zoom in to see more.`}
        </p>
      )}
      {warnings.length > 0 && (
        <p role="status" className="text-xs text-negative">
          {`In red: ${warnings.map((w) => `${w.n} ${w.n === 1 ? "turbine" : "turbines"} ${w.text}`).join(", and ")}. You can still simulate this layout.`}
        </p>
      )}
      {showCables && cables && <CablePanel plan={cables} placing={tool === "grid"} onPlace={() => setTool(tool === "grid" ? "select" : "grid")} />}
      <p className="text-xs text-ink-500">Use Remove, or double-click a turbine, to take it away. Circles show the rotors at true size.</p>
    </AnnotatedCard>
  );
}
