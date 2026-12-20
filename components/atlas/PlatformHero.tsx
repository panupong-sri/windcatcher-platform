import Link from "next/link";
import { ArrowDown, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

const TEAL = "var(--color-wind-500)";
const MINT = "var(--color-wind-300)";
const BLUE = "var(--color-blueprint-400)";
const LINE = "var(--color-night-600)";
const SOFT = "var(--color-haze-400)";

/* Drawings only: none of them shows a real result. */

function Turbine({ x, y, r, base, turn = 0 }: { x: number; y: number; r: number; base: number; turn?: number }) {
  return (
    <g stroke={MINT} strokeWidth="1.5" strokeLinecap="round">
      <line x1={x} x2={x} y1={y} y2={base} stroke={SOFT} />
      {[0, 120, 240].map((a) => (
        <line key={a} x1={x} x2={x} y1={y} y2={y - r} transform={`rotate(${a + turn} ${x} ${y})`} />
      ))}
      <circle cx={x} cy={y} r="2" fill={MINT} stroke="none" />
    </g>
  );
}

function TurbineArt() {
  return (
    <>
      <path d="M6 22 H24 M2 32 H20 M6 42 H24" stroke={BLUE} strokeWidth="1.5" strokeLinecap="round" />
      <Turbine x={54} y={32} r={24} base={72} />
      <path d="M100 10 V68 H184" fill="none" stroke={LINE} strokeWidth="1.5" />
      <path d="M100 68 H112 C126 68 130 22 146 20 H182" fill="none" stroke={TEAL} strokeWidth="2" />
    </>
  );
}

function FarmArt() {
  const spots = [
    [30, 22],
    [30, 58],
    [88, 22],
    [88, 58],
    [146, 22],
    [146, 58],
  ];
  return (
    <>
      {spots.map(([x, y]) => (
        <path key={`${x}-${y}`} d={`M${x} ${y - 7} L${x + 42} ${y - 13} V${y + 13} L${x} ${y + 7} Z`} fill={TEAL} fillOpacity="0.28" />
      ))}
      {spots.map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <line x1={x} x2={x} y1={y - 10} y2={y + 10} stroke={MINT} strokeWidth="2" />
          <circle cx={x} cy={y} r="3" fill={MINT} />
        </g>
      ))}
      <path d="M4 40 H18 M13 35 L18 40 L13 45" fill="none" stroke={BLUE} strokeWidth="1.5" />
    </>
  );
}

function FinancialArt() {
  return (
    <>
      <path d="M10 46 H184" stroke={LINE} strokeWidth="1.5" />
      <rect x="16" y="46" width="14" height="26" fill={BLUE} />
      {[10, 13, 16, 18, 20, 22, 24].map((h, i) => (
        <rect key={h} x={40 + i * 20} y={46 - h} width="14" height={h} fill={TEAL} fillOpacity="0.45" />
      ))}
      <path d="M23 70 C70 62 104 40 178 10" fill="none" stroke={MINT} strokeWidth="2" strokeLinecap="round" />
    </>
  );
}

function WikiArt() {
  return (
    <>
      <path d="M96 20 C80 10 52 10 34 16 V64 C52 58 80 58 96 68 C112 58 140 58 158 64 V16 C140 10 112 10 96 20 Z M96 20 V68" fill="none" stroke={SOFT} strokeWidth="1.5" />
      <path d="M44 50 C52 50 54 26 61 26 S72 48 86 50" fill="none" stroke={MINT} strokeWidth="2" />
      <path d="M108 28 H146 M108 37 H146 M108 46 H132" fill="none" stroke={BLUE} strokeWidth="2" />
    </>
  );
}

const CARDS = [
  {
    href: "/turbine",
    title: "Single Turbine",
    text: "Read the wind at almost any place, pick a turbine or enter your own, and see its yearly energy.",
    action: "Estimate the energy",
    Art: TurbineArt,
  },
  {
    href: "/farm",
    title: "Wind Farm Design",
    text: "Lay out up to 60 turbines, see how much energy the wakes cost, then look around them in 3D.",
    action: "Design a farm",
    Art: FarmArt,
  },
  {
    href: "/financial",
    title: "Financial",
    text: "Turn your farm into a build cost, a running cost and a return, then take the sheets to Excel.",
    action: "Work out the returns",
    Art: FinancialArt,
  },
  {
    href: "/wiki",
    title: "Wiki",
    text: "Learn the physics behind each number, with figures you can play with.",
    action: "Start learning",
    Art: WikiArt,
  },
];

const button = "inline-flex items-center gap-2 border px-4 py-2.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wind-300";

/** First thing visitors see: the simulators and the wiki, ahead of the Atlas. */
export function PlatformHero() {
  return (
    <section aria-labelledby="platform" className="border-b border-night-700">
      <div className="mx-auto max-w-[1480px] px-4 pt-10 pb-10 sm:px-6 sm:pt-14">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
          <div className="max-w-3xl">
            <h1 id="platform" className="text-4xl leading-tight font-semibold text-balance text-haze-100 sm:text-5xl">
              Explore, simulate and learn wind power
            </h1>
            <p className="mt-3 max-w-2xl text-base leading-relaxed text-haze-300">
              See where wind works best, then try one turbine or design a whole farm. The wiki explains how it all works.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/turbine" className={cn(button, "border-wind-500 bg-wind-500 font-semibold text-night-950 hover:border-wind-300 hover:bg-wind-300")}>
              Start with one turbine
              <ArrowRight aria-hidden className="size-4" />
            </Link>
            <a href="#atlas" className={cn(button, "border-night-600 text-haze-100 hover:bg-night-800")}>
              Explore the Atlas
              <ArrowDown aria-hidden className="size-4" />
            </a>
          </div>
        </div>

        <ul className="mt-8 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
          {CARDS.map(({ href, title, text, action, Art }) => (
            <li key={href} className="min-w-0">
              <Link
                href={href}
                className="group flex h-full gap-4 border border-night-700 bg-night-900 p-4 transition-colors hover:border-wind-500 md:flex-col md:gap-3 focus-visible:outline-2 focus-visible:outline-wind-300"
              >
                <svg viewBox="0 0 192 80" aria-hidden className="h-auto w-24 shrink-0 self-start sm:w-48 md:max-w-full">
                  <Art />
                </svg>
                <div className="flex min-w-0 flex-1 flex-col">
                  <h2 className="text-lg font-semibold text-haze-100">{title}</h2>
                  <p className="mt-1 mb-3 text-[13px] leading-relaxed text-haze-300">{text}</p>
                  <span className="mt-auto inline-flex items-center gap-1.5 text-[13px] font-medium text-wind-300">
                    {action}
                    <ArrowRight aria-hidden className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
