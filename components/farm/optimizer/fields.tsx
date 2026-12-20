"use client";

import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Number box that only passes on numbers within its range. */
export function NumberField({
  label, hint, value, min, max, step = 1, onChange,
}: {
  label: string; hint?: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void;
}) {
  const id = useId();
  // What is being typed, while it differs from the value in use.
  const [draft, setDraft] = useState<string | null>(null);
  const valid = (text: string) => text.trim() !== "" && Number(text) >= min && Number(text) <= max;
  const bad = draft !== null && !valid(draft);
  return (
    <div>
      <Label htmlFor={id} className="mb-1 text-xs font-normal">
        {label}
      </Label>
      <Input
        id={id}
        type="number"
        min={min}
        max={max}
        step={step}
        value={draft ?? value}
        aria-invalid={bad}
        aria-describedby={`${id}-hint`}
        onChange={(e) => {
          setDraft(e.target.value);
          if (valid(e.target.value) && Number(e.target.value) !== value) onChange(Number(e.target.value));
        }}
        onBlur={() => setDraft(null)}
      />
      <p id={`${id}-hint`} className={bad ? "mt-1 text-xs text-negative" : "mt-1 text-xs text-ink-500"}>
        {bad ? `Enter a number from ${min} to ${max}.` : hint}
      </p>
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
