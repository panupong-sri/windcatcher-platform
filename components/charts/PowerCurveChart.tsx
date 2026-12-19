"use client";

import "@/lib/chartSetup";
import { Line } from "react-chartjs-2";
import type { ChartOptions } from "chart.js";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import type { TurbineCurve, TurbineSpec } from "@/lib/types";

const options: ChartOptions<"line"> = {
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
        title: (items) => `${items[0].label} m/s`,
        label: (c) => ` ${Number(c.raw).toFixed(0)} kW`,
      },
    },
  },
  scales: {
    y: {
      beginAtZero: true,
      grid: { color: "#E9EEF5" },
      ticks: { color: "#3C4859", font: { size: 10 }, callback: (v) => `${v} kW` },
    },
    x: {
      grid: { display: false },
      title: { display: true, text: "Wind speed [m/s]", color: "#3C4859", font: { size: 10 } },
      ticks: { color: "#3C4859", font: { size: 9 }, maxRotation: 0, autoSkip: true, maxTicksLimit: 12 },
    },
  },
};

export function PowerCurveChart({ curve, spec }: { curve: TurbineCurve; spec: TurbineSpec }) {
  const markers = [
    { ws: spec.cutInMs, label: "Cut-in" },
    { ws: spec.ratedMs, label: "Rated" },
    { ws: spec.cutOutMs, label: "Cut-out" },
  ];

  return (
    <AnnotatedCard accent="wind">
      <AnnotationLabel className="mb-3 block">Power curve</AnnotationLabel>
      <div className="h-56">
        <Line
          data={{
            labels: curve.ws.map((w) => w.toFixed(1)),
            datasets: [
              {
                data: curve.powerKw,
                borderColor: "#1ca89c",
                backgroundColor: "rgba(28,168,156,0.12)",
                borderWidth: 2,
                pointRadius: 0,
                tension: 0.25,
                fill: true,
              },
            ],
          }}
          options={options}
        />
      </div>
      <div className="mt-2 flex flex-wrap gap-4 font-mono text-[11px] text-ink-600">
        {markers.map((m) => (
          <span key={m.label}>
            {m.label}: <span className="text-ink-900">{m.ws.toFixed(1)} m/s</span>
          </span>
        ))}
      </div>
    </AnnotatedCard>
  );
}
