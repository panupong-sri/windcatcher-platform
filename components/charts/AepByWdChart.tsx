"use client";

import "@/lib/chartSetup";
import { Bar } from "react-chartjs-2";
import type { ChartOptions } from "chart.js";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";

const options: ChartOptions<"bar"> = {
  responsive: true,
  maintainAspectRatio: false,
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
        title: (items) => `${items[0].label}°`,
        label: (c) => ` ${Number(c.raw).toFixed(2)} GWh/yr`,
      },
    },
  },
  scales: {
    y: {
      beginAtZero: true,
      grid: { color: "#E9EEF5" },
      ticks: { color: "#3C4859", font: { size: 10 }, callback: (v) => `${v} GWh` },
    },
    x: {
      grid: { display: false },
      title: { display: true, text: "Wind direction [deg]", color: "#3C4859", font: { size: 10 } },
      ticks: { color: "#3C4859", font: { size: 9 }, maxRotation: 0, autoSkip: true, maxTicksLimit: 12 },
    },
  },
};

export function AepByWdChart({ data }: { data: { wdDeg: number; aepGwh: number }[] }) {
  return (
    <AnnotatedCard accent="wind" className="flex min-w-0 flex-col">
      <AnnotationLabel className="mb-3 block">AEP vs. wind direction</AnnotationLabel>
      <div className="relative min-h-56 flex-1">
        <Bar
          data={{
            labels: data.map((d) => d.wdDeg.toFixed(0)),
            datasets: [{ data: data.map((d) => d.aepGwh), backgroundColor: "#2f73b8", borderRadius: 2, maxBarThickness: 10 }],
          }}
          options={options}
        />
      </div>
    </AnnotatedCard>
  );
}
