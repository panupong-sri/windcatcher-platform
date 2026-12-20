"use client";

import { useCallback, useState } from "react";
import { ArrowDown } from "lucide-react";
import { cn } from "@/lib/utils";

export function Panel({
  title,
  hint,
  actions,
  insight,
  className,
  children,
}: {
  title: string;
  hint?: React.ReactNode;
  actions?: React.ReactNode;
  /** One or two sentences worked out from the data on screen. */
  insight?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("flex min-w-0 flex-col border border-night-700 bg-night-900 p-4 sm:p-5", className)}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-56">
          <h3 className="text-[15px] font-semibold text-haze-100">{title}</h3>
          {hint && <p className="mt-0.5 text-xs leading-relaxed text-haze-400">{hint}</p>}
        </div>
        {actions}
      </div>
      {children}
      {insight && <p className="mt-auto pt-4 text-[13px] leading-relaxed text-haze-100">{insight}</p>}
    </section>
  );
}

/** Opening of a chapter: what it asks and what to look for. */
export function ChapterIntro({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <div className="max-w-2xl">
      <h2 id={id} className="scroll-mt-[calc(var(--bars,7rem)+1.5rem)] text-2xl font-semibold text-haze-100 sm:text-3xl">
        {title}
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-haze-300">{children}</p>
    </div>
  );
}

/** One numbered question inside a chapter. */
export function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="mt-12 flex gap-3">
      <span aria-hidden className="flex size-8 shrink-0 items-center justify-center border border-wind-500 font-mono text-sm text-haze-100">
        {n}
      </span>
      <div>
        <h3 className="text-lg font-semibold leading-8 text-haze-100">{title}</h3>
        <p className="text-sm leading-relaxed text-haze-300">{children}</p>
      </div>
    </div>
  );
}

/** Closing line of a chapter: what it found, and the question it leads to. */
export function ChapterEnd({ next, title, children }: { next: string; title: string; children: React.ReactNode }) {
  return (
    <div className="mt-10 flex flex-wrap items-center justify-between gap-x-10 gap-y-4 border-l-2 border-wind-500 py-1 pl-5">
      <p className="max-w-3xl text-base leading-relaxed text-haze-100">{children}</p>
      <a
        href={`#${next}`}
        className="inline-flex items-center gap-2 border border-night-600 px-4 py-2.5 text-sm text-haze-100 transition-colors hover:bg-night-800 focus-visible:outline-2 focus-visible:outline-wind-300"
      >
        {title}
        <ArrowDown aria-hidden className="size-4 text-wind-300" />
      </a>
    </div>
  );
}

/** A visible name above a group of choices. */
export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="mb-1.5 text-xs text-haze-400">{label}</p>
      {children}
    </div>
  );
}

export function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; disabled?: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full flex-wrap border border-night-600">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          disabled={!!o.disabled}
          title={o.disabled}
          onClick={() => onChange(o.value)}
          className={cn(
            "px-3 py-1.5 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-wind-300",
            o.value === value ? "bg-wind-500 font-semibold text-night-950" : "text-haze-300 hover:bg-night-800",
            o.disabled && "cursor-not-allowed opacity-40 hover:bg-transparent",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Slider({
  label,
  value,
  display,
  min,
  max,
  step = 1,
  disabled = false,
  onChange,
}: {
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  step?: number;
  disabled?: boolean;
  onChange: (v: number) => void;
}) {
  return (
    <label className={cn("block min-w-0", disabled && "opacity-40")}>
      <span className="flex justify-between gap-3 text-xs text-haze-300">
        <span>{label}</span>
        <span className="font-mono text-haze-100">{display}</span>
      </span>
      <input
        type="range"
        aria-valuetext={display}
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1.5 h-1.5 w-full cursor-pointer accent-wind-500 disabled:cursor-not-allowed"
      />
    </label>
  );
}

export function Legend({ items, onHover }: { items: { id: string; name: string; color: string; dash?: boolean; note?: string }[]; onHover?: (id: string | null) => void }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-haze-300">
      {items.map((s) => (
        <li key={s.id} className="flex items-center gap-1.5" onPointerEnter={() => onHover?.(s.id)} onPointerLeave={() => onHover?.(null)}>
          <svg width="16" height="6" aria-hidden>
            <line x1="0" x2="16" y1="3" y2="3" stroke={s.color} strokeWidth="3" strokeDasharray={s.dash ? "4 3" : undefined} />
          </svg>
          {s.name}
          {s.note && <span className="font-mono text-haze-100">{s.note}</span>}
        </li>
      ))}
    </ul>
  );
}

export function TextButton({ className, ...props }: React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      className={cn(
        "border border-night-600 px-2.5 py-1 text-xs text-haze-300 transition-colors hover:bg-night-800 disabled:cursor-default disabled:opacity-40",
        className,
      )}
      {...props}
    />
  );
}

export function ScaleKey({ gradient, from, to }: { gradient: string; from: string; to: string }) {
  return (
    <div className="flex items-center gap-2 font-mono text-[11px] text-haze-400">
      <span>{from}</span>
      <span aria-hidden className="h-2 w-28 rounded-[1px]" style={{ background: gradient }} />
      <span>{to}</span>
    </div>
  );
}

/** Width of an element in pixels, so SVG text keeps its size on any screen. */
export function useWidth(initial = 600): [(el: HTMLElement | null) => (() => void) | void, number] {
  const [width, setWidth] = useState(initial);
  const ref = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const watch = new ResizeObserver(([entry]) => setWidth(Math.max(200, Math.round(entry.contentRect.width))));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return [ref, width];
}

export function clock(hour: number): string {
  const minutes = Math.round(hour * 60) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
export function bearing(deg: number): string {
  return `${Math.round(deg)}° ${COMPASS[Math.round(deg / 45) % 8]}`;
}
