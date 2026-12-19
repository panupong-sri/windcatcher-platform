"use client";

import "@/lib/chartSetup";
import { Line } from "react-chartjs-2";
import type { ChartOptions } from "chart.js";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";

function makeOptions(unit: string, color: string, yMax?: number): ChartOptions<"line"> {
  return {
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
        padding: 8,
        callbacks: {
          title: (items) => `Day ${Number(items[0].label).toFixed(1)}`,
          label: (c) => ` ${Number(c.raw).toFixed(1)} ${unit}`,
        },
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        max: yMax,
        grid: { color: "#E9EEF5" },
        ticks: { color: "#3C4859", font: { size: 9 }, maxTicksLimit: 4 },
      },
      x: {
        grid: { display: false },
        ticks: { color: "#3C4859", font: { size: 9 }, maxRotation: 0, maxTicksLimit: 8, callback: (_, i, ticks) => (i === 0 || i === ticks.length - 1 ? undefined : "") },
      },
    },
    elements: { point: { radius: 0 }, line: { borderWidth: 1.5, tension: 0.15 } },
  };
}

export function TimeSeriesPanel({
  timeDays,
  wdDeg,
  wsMs,
  ti,
}: {
  timeDays: number[];
  wdDeg: number[];
  wsMs: number[];
  ti: number;
}) {
  const labels = timeDays.map((d) => d.toFixed(2));
  const tiSeries = timeDays.map(() => ti * 100);

  return (
    <AnnotatedCard accent="wind" className="space-y-4">
      <AnnotationLabel>Trailing 30-day wind time series</AnnotationLabel>
      <div className="h-24">
        <div className="mb-1 font-mono text-[10px] text-muted-foreground uppercase">Wind direction [deg]</div>
        <Line
          data={{ labels, datasets: [{ data: wdDeg, borderColor: "#2f73b8", fill: false }] }}
          options={makeOptions("deg", "#2f73b8", 360)}
        />
      </div>
      <div className="h-24">
        <div className="mb-1 font-mono text-[10px] text-muted-foreground uppercase">Wind speed [m/s]</div>
        <Line
          data={{ labels, datasets: [{ data: wsMs, borderColor: "#1ca89c", backgroundColor: "rgba(28,168,156,0.12)", fill: true }] }}
          options={makeOptions("m/s", "#1ca89c")}
        />
      </div>
      <div className="h-24">
        <div className="mb-1 font-mono text-[10px] text-muted-foreground uppercase">
          Turbulence intensity [%] <span className="normal-case text-ink-400">— user-set constant, not measured</span>
        </div>
        <Line
          data={{ labels, datasets: [{ data: tiSeries, borderColor: "#E28A1E", borderDash: [4, 3], fill: false }] }}
          options={makeOptions("%", "#E28A1E", Math.max(20, ti * 150))}
        />
      </div>
    </AnnotatedCard>
  );
}
