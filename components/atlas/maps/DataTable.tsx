"use client";

import { useState } from "react";

export type Column<T> = { label: string; value: (row: T) => number | string; show?: (row: T) => string };

/** The numbers behind a map. Click a heading to sort. */
export function DataTable<T>({ summary, rows, columns }: { summary: string; rows: T[]; columns: Column<T>[] }) {
  const [sort, setSort] = useState({ by: 0, up: true });
  const { value } = columns[sort.by];
  const missing = (v: number | string) => typeof v === "number" && Number.isNaN(v);
  const sorted = [...rows].sort((a, b) => {
    const [x, y] = [value(a), value(b)];
    if (missing(x) || missing(y)) return Number(missing(x)) - Number(missing(y));
    return (typeof x === "string" ? x.localeCompare(y as string) : x - (y as number)) * (sort.up ? 1 : -1);
  });
  return (
    <details className="mt-4 border border-night-700 bg-night-900">
      <summary className="cursor-pointer px-4 py-3 text-sm text-haze-300 hover:text-haze-100 sm:px-5">{summary}</summary>
      <div className="max-h-96 overflow-auto border-t border-night-700">
        <table className="w-full min-w-[560px] text-left text-xs">
          <thead className="sticky top-0 bg-night-800 text-haze-300">
            <tr>
              {columns.map((c, i) => (
                <th key={c.label} aria-sort={sort.by === i ? (sort.up ? "ascending" : "descending") : "none"} className="px-4 py-2 font-medium sm:px-5">
                  <button type="button" onClick={() => setSort({ by: i, up: sort.by === i ? !sort.up : i === 0 })} className="hover:text-haze-100">
                    {c.label}
                    {sort.by === i && (sort.up ? " ↑" : " ↓")}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((row) => (
              <tr key={String(columns[0].value(row))} className="border-t border-night-700/60 text-haze-300">
                {columns.map((c, i) => (
                  <td key={c.label} className={`px-4 py-1.5 sm:px-5 ${i ? "font-mono" : "text-haze-100"}`}>
                    {missing(c.value(row)) ? "no data" : c.show ? c.show(row) : c.value(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
