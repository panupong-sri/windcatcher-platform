"use client";

import { useMemo, useState } from "react";
import "@/lib/chartSetup";
import { Line } from "react-chartjs-2";
import type { ChartOptions } from "chart.js";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { cn } from "@/lib/utils";

const options: ChartOptions<"line"> = {
  responsive: true,
  maintainAspectRatio: false,
  animation: false,
  plugins: {
    legend: { display: false },
    tooltip: {
      backgroundColor: "#ffffff",
      titleColor: "#17202B",
      bodyColor: "#3C4859",
      borderColor: "#D8E1EC",
      borderWidth: 1,
      padding: 10,
      callbacks: {
        title: (items) => `Day ${Number(items[0].label).toFixed(1)}`,
        label: (c) => ` ${Number(c.raw).toLocaleString(undefined, { maximumFractionDigits: 0 })} kW`,
      },
    },
  },
  scales: {
    y: {
      beginAtZero: true,
      grid: { color: "#E9EEF5" },
      ticks: { color: "#3C4859", font: { size: 10 }, callback: (v) => `${Number(v).toLocaleString()} kW` },
    },
    x: {
      grid: { display: false },
      title: { display: true, text: "Time [day]", color: "#3C4859", font: { size: 10 } },
      ticks: { color: "#3C4859", font: { size: 9 }, maxRotation: 0, maxTicksLimit: 10 },
    },
  },
  elements: { point: { radius: 0 }, line: { borderWidth: 1.5, tension: 0.1 } },
};

export function PowerVsTimeChart({
  timeDays,
  perTurbineKw,
  selectedTurbineId,
  showFarmTotalToggle = true,
}: {
  timeDays: number[];
  perTurbineKw: number[][];
  selectedTurbineId: number;
  showFarmTotalToggle?: boolean;
}) {
  const [mode, setMode] = useState<"selected" | "total">("selected");
  const labels = timeDays.map((d) => d.toFixed(2));

  const series = useMemo(() => {
    if (mode === "total" || perTurbineKw.length === 1) {
      const totals = timeDays.map((_, t) => perTurbineKw.reduce((s, arr) => s + (arr[t] ?? 0), 0));
      return { data: totals, label: "Farm total power", color: "#0e6e66" };
    }
    return { data: perTurbineKw[selectedTurbineId] ?? [], label: `Turbine ${selectedTurbineId} power`, color: "#1ca89c" };
  }, [mode, perTurbineKw, selectedTurbineId, timeDays]);

  return (
    <AnnotatedCard accent="wind">
      <div className="mb-3 flex items-center justify-between">
        <AnnotationLabel>Power vs. time — {series.label}</AnnotationLabel>
        {showFarmTotalToggle && perTurbineKw.length > 1 && (
          <div className="flex gap-1.5">
            {(["selected", "total"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={cn(
                  "border px-2 py-0.5 font-mono text-[10px] uppercase",
                  mode === m ? "border-wind-500 bg-wind-50 text-wind-700" : "border-paper-200 text-ink-600"
                )}
              >
                {m === "selected" ? "Selected turbine" : "Farm total"}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="h-56">
        <Line
          data={{
            labels,
            datasets: [{ data: series.data, borderColor: series.color, backgroundColor: `${series.color}1F`, fill: true }],
          }}
          options={options}
        />
      </div>
    </AnnotatedCard>
  );
}
