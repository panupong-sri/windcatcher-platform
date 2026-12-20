"use client";

import Link from "next/link";
import { Choices } from "@/components/charts/chartKit";
import { CostSheet } from "@/components/financial/CostSheet";
import { DesignSummary } from "@/components/financial/DesignSummary";
import { EnergyForm, TermsForm } from "@/components/financial/FinanceForm";
import { Returns } from "@/components/financial/Returns";
import { AnnotatedCard } from "@/components/ui/blueprint";
import { StepSection } from "@/components/ui/step-section";
import { NumberField } from "@/components/farm/optimizer/fields";
import type { Currency } from "@/lib/finance/money";
import { useFinances } from "@/lib/finance/useFinances";
import { useWindCatcherStore } from "@/lib/store";

const CURRENCIES: Currency[] = ["USD", "THB"];
const LAND_BUILD =
  "The total starts from the world average for wind farms on land (IRENA, 2024), adjusted for this turbine's size, as on the Wind Farm Design page. A US study (NREL, 2024) gives the split. Roads and cables follow your layout and match the average at 7 rotor diameters per turbine. The cost of a line to the grid is our own rough estimate. Without a grid point, the farm is priced as if the grid were next door.";
const SEA_BUILD =
  "The total starts from the world average for wind farms at sea (IRENA, 2024). A US study of a 600 MW farm (NREL, 2024) gives the split, so a small farm or a first one in Thailand would probably cost more. Cables between turbines follow your layout. ";
const FIXED = "Foundations and their installation get dearer with depth. Sources disagree on how much: ours is a fit to monopile prices that vary widely. ";
const FLOATING = "Floating farms follow NREL's ratio to fixed ones, the same at every depth. ";
const EXPORT = "The export cable costs the same per km for any farm up to 300 MW, so it weighs heavily on a small one.";
const ON_SHORE = "The substation and the line to the grid are priced as on land.";
const button = "inline-flex border border-wind-500 bg-wind-50 px-4 py-2 text-sm font-medium text-wind-700 hover:bg-wind-100";

export default function FinancialPage() {
  const finances = useFinances();
  const { finance, setFinance } = useWindCatcherStore();
  if (!finances)
    return (
      <AnnotatedCard accent="wind" className="space-y-3 text-center">
        <h1 className="font-heading text-lg font-semibold text-ink-900">Design a farm first</h1>
        <p className="text-sm text-ink-600">This page works out the costs and returns of your farm. Simulate one on the Wind Farm Design page, then come back.</p>
        <Link href="/farm" className={button}>
          Go to Wind Farm Design
        </Link>
      </AnnotatedCard>
    );

  const { farm, capex, opex, terms, currency } = finances;
  const atSea = farm.type !== "land";
  return (
    <div className="space-y-12">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="max-w-2xl">
          <h1 className="font-heading text-2xl font-semibold text-ink-900">Costs and returns</h1>
          <p className="mt-1 text-sm text-ink-600">An early estimate for your farm design. It starts from average costs and Thailand&rsquo;s wind tariff. Change any number and the results follow.</p>
        </div>
        <div className="flex items-end gap-3">
          <div className="space-y-1">
            <span className="block text-xs text-ink-600">Show money in</span>
            <Choices label="Currency" options={["$ dollars", "฿ baht"]} value={CURRENCIES.indexOf(currency)} onChange={(i) => setFinance({ currency: CURRENCIES[i] })} />
          </div>
          <div className="w-28">
            <NumberField label="Baht per dollar" value={terms.fx} min={1} max={1000} step={0.1} onChange={(fx) => setFinance({ terms: { ...finance.terms, fx } })} />
          </div>
        </div>
      </div>

      <StepSection n={1} title="Check the design" hint={<>From your last simulation on the <Link href="/farm" className="text-blueprint-600 hover:underline">Wind Farm Design</Link>{" page."}</>}>
        <DesignSummary farm={farm} />
      </StepSection>

      <StepSection n={2} title="Set the energy sold" hint="The simulation only takes off wake losses. Machines also stop for repairs, and cables lose some power.">
        <EnergyForm finances={finances} />
      </StepSection>

      <StepSection n={3} title="Estimate the build cost (CAPEX)" hint="What it costs to build the farm, paid once. Type your own unit cost where you have a quote.">
        <CostSheet
          sheet={capex} mw={farm.mw} name="Build cost"
          note={atSea ? SEA_BUILD + (farm.type === "floating" ? FLOATING : FIXED) + (farm.onShore ? ON_SHORE : EXPORT) : LAND_BUILD}
        />
      </StepSection>

      <StepSection n={4} title="Estimate the running cost (OPEX)" hint="What it costs to keep the farm running each year, in today's money.">
        <CostSheet
          sheet={opex} mw={farm.mw} name="Running cost" per=" a year"
          note={
            atSea
              ? "The total starts from the world average at sea (IRENA, 2024). A US study (NREL, 2024) gives the split, and lower costs for floating farms because their turbines are towed to port for repairs. The sea lease is in the build cost."
              : "The total starts from IRENA's figure for most countries outside the OECD. The split is our own estimate. Land rent follows the area of your farm."
          }
        />
      </StepSection>

      <StepSection n={5} title="Set the price, loan and tax" hint="Starts with Thailand's tariff for wind and typical terms. Check the loan and tax holiday with your bank and the BOI.">
        <TermsForm finances={finances} />
      </StepSection>

      <StepSection n={6} title="Review the returns" hint="What the project earns, what its owners earn after the loan, and what could change it.">
        <Returns finances={finances} />
      </StepSection>
    </div>
  );
}
