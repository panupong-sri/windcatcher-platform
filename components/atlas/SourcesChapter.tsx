import type { ReactNode } from "react";
import { ChapterIntro } from "./ui";

function Out({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener" className="text-haze-100 underline underline-offset-2 hover:text-white">
      {children}
    </a>
  );
}

const ITEMS: [string, ReactNode][] = [
  [
    "Energy in the Wind lab",
    "Wind speeds follow a Weibull distribution, multiplied by the turbine's power curve and checked against PyWake. Energy is before wakes, downtime and electrical losses. Wind changes with height by a power law, with one exponent for the whole year.",
  ],
  [
    "Wake losses",
    <>
      Pre-run with <Out href="https://topfarm.pages.windenergy.dtu.dk/PyWake/">PyWake</Out> for every whole degree of wind direction and every
      half m/s from 3 to 25 m/s. The simulator steps by 5° and 1 m/s, so its losses can differ by a few tenths of a point.
    </>,
  ],
  [
    "Wake models",
    "These are fast engineering models. They assume flat ground and the same wind across the whole farm. Turbulence is set to 10% everywhere. The wake drawing is a close sketch from the same models. The spread between the four models is a guide to the uncertainty, not its full size.",
  ],
  [
    "Wind at Huai Bong and Horns Rev",
    <>
      <Out href="https://open-meteo.com/">Weather data by Open-Meteo.com</Out>,{" "}
      <Out href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Out>, from the Copernicus ERA5 reanalysis for 2021 to 2023, summarised
      into 16 directions at 70 m for the farm, and as mean speed, steadiness and shear at 100 m for the Wind lab. ERA5 averages over roughly 25 km, so it smooths out ridges. Wind at Huai Bong is probably stronger than
      shown, which would lower the share lost to wakes. Trust the directions more than the energy.
    </>,
  ],
  [
    "Example winds",
    "“Two monsoons” and “Even from all sides” are made up to show a pattern. They don't describe a real place.",
  ],
  [
    "Turbines and land",
    "Power curves come from PyWake. The DTU 10 MW is a research design, not a product. The low-wind 3.35 MW is a generic turbine from PyWake's calculator with a 130 m rotor; the simulator has it too. The simulator's IEA 3.35 MW has the same size, but a simplified benchmark curve that gives much less energy in weak wind, so it isn't used here. The farm uses the Vestas V80 (2 MW, 80 m rotor, 70 m hub). Each turbine counts as using spacing × spacing of land. The stretched layout is 1.5 times longer one way and 1.5 times shorter the other. Closer than about 3 diameters, these models are least reliable.",
  ],
  ["Not included", "Downtime, electrical losses, air density, hills, noise, and limits on where turbines may stand."],
];

export function SourcesChapter() {
  return (
    <div className="mx-auto max-w-[1480px] border-t border-night-700 px-4 py-12 sm:px-6">
      <ChapterIntro id="sources" title="Sources and limits">
        Where the numbers come from, and how far to trust them.
      </ChapterIntro>
      <dl className="mt-6 grid grid-cols-1 gap-x-10 gap-y-6 md:grid-cols-2">
        {ITEMS.map(([name, text]) => (
          <div key={name}>
            <dt className="text-sm font-semibold text-haze-100">{name}</dt>
            <dd className="mt-1 text-sm leading-relaxed text-haze-300">{text}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
