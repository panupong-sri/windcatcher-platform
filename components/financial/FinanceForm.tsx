"use client";

import { Choices } from "@/components/charts/chartKit";
import { NumberField } from "@/components/farm/optimizer/fields";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { yearlyMwh, type Level, type Terms } from "@/lib/finance/cashflow";
import { percent } from "@/lib/finance/money";
import type { useFinances } from "@/lib/finance/useFinances";
import { useWindCatcherStore } from "@/lib/store";

type Props = { finances: NonNullable<ReturnType<typeof useFinances>> };
type Field = { key: Exclude<keyof Terms, "level">; label: string; hint?: string; min: number; max: number; step?: number };

const LEVELS: Level[] = [50, 75, 90];
const LEVEL_TEXT: Record<Level, string> = {
  50: "The middle estimate: half of all outcomes are better, half are worse.",
  75: "A careful estimate: a 75% chance of making at least this much.",
  90: "A cautious estimate: a 90% chance of making at least this much. Banks often use it.",
};

const GROUPS: { title: string; fields: Field[] }[] = [
  {
    title: "Price",
    fields: [
      { key: "price", label: "Price of power (฿ per kWh)", hint: "Thailand's 2022–2030 wind tariff is 3.1014 for 25 years.", min: 0, max: 100, step: 0.01 },
      { key: "priceRise", label: "Rise of the price (% a year)", hint: "0 for Thailand's fixed tariff.", min: -20, max: 20, step: 0.5 },
      { key: "fund", label: "Power Development Fund (฿ per kWh)", hint: "Paid out of the price. The rate is from a news report; check it with the ERC.", min: 0, max: 10, step: 0.01 },
      { key: "inflation", label: "Rise of the running cost (% a year)", hint: "Our assumption.", min: -5, max: 20, step: 0.5 },
      { key: "life", label: "Lifetime (years)", hint: "Starts with the farm page's value.", min: 5, max: 40 },
      { key: "discount", label: "Return wanted (% a year)", hint: "The discount rate, with inflation. Starts from the farm page's rate plus inflation.", min: 0, max: 40, step: 0.5 },
    ],
  },
  {
    title: "Loan",
    fields: [
      { key: "loan", label: "Share borrowed (%)", hint: "Our assumption. Enter 0 for no loan.", min: 0, max: 90, step: 5 },
      { key: "loanRate", label: "Interest (% a year)", hint: "Our assumption.", min: 0, max: 30, step: 0.25 },
      { key: "loanYears", label: "Length (years)", hint: "Our assumption. Equal payments each year.", min: 1, max: 40 },
    ],
  },
  {
    title: "Tax",
    fields: [
      { key: "tax", label: "Company tax (%)", hint: "Thailand's rate is 20%.", min: 0, max: 60 },
      { key: "holiday", label: "Years without tax", hint: "BOI promotion can give wind farms 8 years. Check the current notice.", min: 0, max: 40 },
      { key: "writeOff", label: "Write-off time (years)", hint: "Our assumption, in equal parts. Thai rules allow faster.", min: 1, max: 40 },
    ],
  },
];

function Fields({ fields, finances }: Props & { fields: Field[] }) {
  const { finance, setFinance } = useWindCatcherStore();
  const whole = (key: Field["key"], v: number) => (["life", "loanYears", "holiday", "writeOff"].includes(key) ? Math.round(v) : v);
  return (
    <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
      {fields.map(({ key, ...field }) => (
        <NumberField key={key} {...field} value={finances.terms[key]} onChange={(v) => setFinance({ terms: { ...finance.terms, [key]: whole(key, v) } })} />
      ))}
    </div>
  );
}

export function EnergyForm({ finances }: Props) {
  const { finance, setFinance } = useWindCatcherStore();
  const { terms, project, farm, returns } = finances;
  return (
    <AnnotatedCard accent="wind" className="space-y-5">
      <Fields
        finances={finances}
        fields={[
          { key: "losses", label: "Other losses (%)", hint: "Repairs, cables and dirty blades, after wakes. Our assumption.", min: 0, max: 50 },
          { key: "ageing", label: "Lost to ageing (% a year)", hint: "Our assumption.", min: 0, max: 5, step: 0.1 },
          { key: "uncertainty", label: "Uncertainty (%)", hint: "One standard deviation of the yearly energy. Our assumption.", min: 0, max: 40 },
        ]}
      />
      <div className="space-y-2 border-t border-paper-200 pt-4">
        <p className="text-xs text-ink-600">Energy estimate to use</p>
        <Choices
          label="Energy estimate"
          options={LEVELS.map((l) => `P${l} · ${(yearlyMwh(project, l) / 1000).toFixed(1)} GWh`)}
          value={LEVELS.indexOf(terms.level)}
          onChange={(i) => setFinance({ terms: { ...finance.terms, level: LEVELS[i] } })}
        />
        <p className="text-sm text-ink-700">
          {`${LEVEL_TEXT[terms.level]} The farm sells ${returns.firstGwh.toFixed(1)} GWh in its first year, a capacity factor of ${percent((returns.firstGwh * 1000) / (farm.mw * 8760))}.`}
        </p>
      </div>
    </AnnotatedCard>
  );
}

export function TermsForm({ finances }: Props) {
  const { finance, setFinance } = useWindCatcherStore();
  const changed = Object.keys(finance.terms).length > 0;
  return (
    <AnnotatedCard accent="wind" className="space-y-6">
      {finances.farm.type !== "land" && (
        <p role="note" className="border border-paper-200 bg-paper-50 p-3 text-sm text-ink-900">
          Thailand&rsquo;s tariff below was set for wind farms on land. We found no Thai tariff for wind at sea, so type the price you expect.
        </p>
      )}
      {GROUPS.map((g) => (
        <div key={g.title} className="space-y-3">
          <AnnotationLabel className="block">{g.title}</AnnotationLabel>
          <Fields finances={finances} fields={g.fields} />
        </div>
      ))}
      {changed && (
        <button type="button" onClick={() => setFinance({ terms: {} })} className="text-xs text-blueprint-600 hover:underline">
          Reset the terms in Steps 2 and 5, and the exchange rate
        </button>
      )}
    </AnnotatedCard>
  );
}
