"use client";

import { useEffect, useRef, useState } from "react";
import { Grid3x3, Minus, Move, Plus, Trash2 } from "lucide-react";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { generateGrid, type GridParams } from "@/lib/layoutGrid";
import type { LayoutPoint } from "@/lib/types";

export const MAX_TURBINES = 60;

type Box = { minX: number; maxY: number; width: number; height: number };

/** The area to show, in metres: every turbine plus a margin. */
function fitBox(layout: LayoutPoint[], diameterM: number): Box {
  const margin = Math.max(diameterM * 2, 100);
  const xs = layout.length ? layout.map((p) => p.x) : [0];
  const ys = layout.length ? layout.map((p) => p.y) : [0];
  const minX = Math.min(...xs) - margin;
  const maxY = Math.max(...ys) + margin;
  return {
    minX,
    maxY,
    width: Math.max(Math.max(...xs) + margin - minX, 200),
    height: Math.max(maxY - (Math.min(...ys) - margin), 200),
  };
}

const TOOLS = [
  { key: "select", label: "Drag turbines", icon: Move },
  { key: "add", label: "Add", icon: Plus },
  { key: "remove", label: "Remove", icon: Minus },
] as const;

export function LayoutDesigner({
  layout,
  onLayoutChange,
  gridParams,
  onGridParamsChange,
  diameterM,
}: {
  layout: LayoutPoint[];
  onLayoutChange: (layout: LayoutPoint[]) => void;
  gridParams: GridParams;
  onGridParamsChange: (params: GridParams) => void;
  diameterM: number;
}) {
  const [tool, setTool] = useState<"select" | "add" | "remove">("select");
  // The view stays still during a drag, and refits when the turbine is dropped.
  const [drag, setDrag] = useState<{ id: number; box: Box } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  // Browsers ignore touch-action on shapes inside an SVG, so a finger on a
  // turbine would scroll the page. React's touch listeners can't prevent that.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || tool !== "select") return;
    const keep = (e: TouchEvent) => {
      if (e.cancelable && (e.target as Element).hasAttribute("data-turbine")) e.preventDefault();
    };
    svg.addEventListener("touchstart", keep, { passive: false });
    return () => svg.removeEventListener("touchstart", keep);
  }, [tool]);

  const { minX, maxY, width, height } = drag?.box ?? fitBox(layout, diameterM);
  const viewBox = `${minX} ${-maxY} ${width} ${height}`;
  const turbineRadius = Math.max(diameterM / 2, width / 120);

  function clientToMeters(clientX: number, clientY: number): LayoutPoint | null {
    const svg = svgRef.current;
    if (!svg) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const local = pt.matrixTransform(ctm.inverse());
    return { x: Math.round(local.x), y: Math.round(-local.y) };
  }

  function handleCanvasClick(e: React.MouseEvent<SVGSVGElement>) {
    if (tool !== "add") return;
    const p = clientToMeters(e.clientX, e.clientY);
    if (!p || layout.length >= MAX_TURBINES) return;
    onLayoutChange([...layout, p]);
  }

  function handleTurbineDown(e: React.PointerEvent<SVGCircleElement>, id: number) {
    if (tool !== "select") return;
    svgRef.current?.setPointerCapture(e.pointerId);
    setDrag({ id, box: { minX, maxY, width, height } });
  }

  function handlePointerMove(e: React.PointerEvent<SVGSVGElement>) {
    if (!drag) return;
    const p = clientToMeters(e.clientX, e.clientY);
    if (!p) return;
    const inside = {
      x: Math.min(Math.max(p.x, Math.ceil(minX)), Math.floor(minX + width)),
      y: Math.min(Math.max(p.y, Math.ceil(maxY - height)), Math.floor(maxY)),
    };
    onLayoutChange(layout.map((pt, i) => (i === drag.id ? inside : pt)));
  }

  function handleDelete(id: number) {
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
          onClick={() => onLayoutChange([])}
          className="ml-auto flex items-center gap-1 text-xs text-ink-600 hover:text-negative"
        >
          <Trash2 className="h-3 w-3" /> Clear all
        </button>
      </div>

      <svg
        ref={svgRef}
        viewBox={viewBox}
        className={cn("h-80 w-full border border-paper-200 bg-paper-50", tool === "add" ? "cursor-crosshair" : "cursor-default")}
        onClick={handleCanvasClick}
        onPointerMove={handlePointerMove}
        onPointerUp={() => setDrag(null)}
        onPointerCancel={() => setDrag(null)}
      >
        {layout.map((p, i) => (
          <g key={i} transform={`translate(${p.x}, ${-p.y})`}>
            <circle
              r={turbineRadius / 2}
              fill="#1ca89c"
              fillOpacity={0.25}
              stroke="#0e6e66"
              strokeWidth={width / 400}
            />
            <circle r={width / 220} fill="#0e6e66" />
            <text y={-turbineRadius / 2 - width / 120} textAnchor="middle" className="fill-ink-700 [font-size:calc(var(--label)*1px)] max-sm:[font-size:calc(var(--label)*2px)]" style={{ "--label": width / 60 } as React.CSSProperties}>
              {i}
            </text>
            {/* Larger than the drawing, so a finger can hit it. */}
            <circle
              r={turbineRadius * 1.4}
              fill="transparent"
              data-turbine
              onPointerDown={(e) => handleTurbineDown(e, i)}
              onClick={(e) => {
                if (tool !== "remove") return;
                e.stopPropagation();
                handleDelete(i);
              }}
              onDoubleClick={() => tool === "select" && handleDelete(i)}
              className={tool === "select" ? "cursor-move" : tool === "remove" ? "cursor-pointer" : ""}
            />
          </g>
        ))}
      </svg>
      <p className="text-xs text-ink-500">Use Remove, or double-click a turbine, to take it away. Coordinates are metres relative to the site reference point (the map pin).</p>
    </AnnotatedCard>
  );
}
