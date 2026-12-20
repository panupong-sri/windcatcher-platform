"use client";

import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Number box that only passes on numbers within its range, or null when `blank` text allows it to be empty. */
export function NumberField({
  label, hint, value, min, max, step = 1, blank, bare, disabled, onChange, onBlank,
}: {
  label: string; hint?: string; value: number | null; min: number; max: number; step?: number; onChange: (v: number) => void;
  disabled?: boolean;
  /** For a table cell: the label is only read out, and the hint left out. */
  bare?: boolean;
  /** Shown in the empty box. */
  blank?: string;
  /** Makes an empty box a valid answer. */
  onBlank?: () => void;
}) {
  const id = useId();
  // What is being typed, while it differs from the value in use.
  const [draft, setDraft] = useState<string | null>(null);
  const valid = (text: string) => text.trim() !== "" && Number(text) >= min && Number(text) <= max;
  const empty = (text: string) => onBlank !== undefined && text.trim() === "";
  const bad = draft !== null && !valid(draft) && !empty(draft);
  return (
    <div>
      <Label htmlFor={id} className={bare ? "sr-only" : "mb-1 text-xs font-normal"}>
        {label}
      </Label>
      <Input
        id={id}
        type="number"
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        placeholder={blank}
        value={draft ?? value ?? ""}
        aria-invalid={bad}
        aria-describedby={`${id}-hint`}
        onChange={(e) => {
          setDraft(e.target.value);
          // A browser also reports unfinished text such as "-" as empty.
          if (empty(e.target.value) && !e.target.validity.badInput) return value !== null && onBlank!();
          if (valid(e.target.value) && Number(e.target.value) !== value) onChange(Number(e.target.value));
        }}
        onBlur={() => setDraft(null)}
        className={bare ? "h-8 px-2 text-right font-mono text-xs" : undefined}
      />
      {(!bare || bad) && (
        <p id={`${id}-hint`} className={bad ? "mt-1 text-xs text-negative" : "mt-1 text-xs text-ink-500"}>
          {bad ? `Enter a number from ${min.toLocaleString("en")} to ${max.toLocaleString("en")}.` : hint}
        </p>
      )}
    </div>
  );
}

export function LimitSlider({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const id = useId();
  return (
    <div>
      <Label htmlFor={id} className="mb-1 flex justify-between text-xs font-normal">
        <span>Most wake loss to accept</span>
        <span className="font-mono text-sm font-semibold text-ink-900">{value}%</span>
      </Label>
      <input id={id} type="range" min={1} max={20} step={0.5} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-wind-700" />
      <p className="mt-1 text-xs text-ink-500">Lower means more energy from each turbine, but more land.</p>
    </div>
  );
}
