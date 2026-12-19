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
    "Wind on the maps",
    <>
      <Out href="https://doi.org/10.11583/DTU.28955267">Global Wind Atlas 4</Out> by the Technical University of Denmark (DTU),{" "}
      <Out href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Out>: mean wind climate at 100 m for 2008 to 2017 and air density. Its
      250 m map is read here at about 500 m, with sea and large lakes left out, then summarised into 1° cells and turned into energy with this
      app&apos;s power curves. DTU has not endorsed this page. Information obtained from the{" "}
      <Out href="https://globalwindatlas.info">Global Wind Atlas version 4.0</Out>, a free, web-based application developed, owned and operated
      by DTU and released in partnership with the World Bank Group, using data provided by Vortex and funding from ESMAP. Method:{" "}
      <Out href="https://doi.org/10.1175/BAMS-D-21-0075.1">Davis et al., 2023</Out>.
    </>,
  ],
  [
    "How far to trust the map",
    "The map compares regions. The wind model is least reliable in steep mountains, and it uses one combined distribution of wind speed for all directions. Thin air is counted as slower wind. “Windiest 10%” is the windiest tenth of the land in each cell, whether or not it can be built on. Ice sheets and glaciers are left out.",
  ],
  [
    "Months on the maps",
    <>
      The share of each month comes from <Out href="https://power.larc.nasa.gov/">NASA POWER</Out> (MERRA-2 wind at 50 m, 2001 to 2025), and the
      level from the Global Wind Atlas. One steadiness value is used for all months. Its grid is about 50 km, so mountain valleys and coasts may
      follow a different calendar.
    </>,
  ],
  [
    "Costs on the maps",
    <>
      Build cost is the 2024 world average of $1,041 per kW for wind on land, and running cost the $38 per kW a year assumed for most countries
      outside the OECD, both from IRENA&apos;s{" "}
      <Out href="https://www.irena.org/Publications/2025/Jun/Renewable-Power-Generation-Costs-in-2024">Renewable Power Generation Costs in 2024</Out>.
      Real costs differ by country. Country financing adds points to the discount rate, worked out from{" "}
      <Out href="https://pages.stern.nyu.edu/~adamodar/New_Home_Page/datafile/ctryprem.html">Aswath Damodaran&apos;s country risk premiums</Out>,
      January 2026, with 70% debt. Losses of 15% are our assumption. Grid connection beyond the project, taxes and subsidies are left out.
    </>,
  ],
  [
    "Borders",
    <>
      From <Out href="https://www.naturalearthdata.com/">Natural Earth</Out>, public domain. They show who controls an area in practice and are
      not a statement about any border.
    </>,
  ],
  [
    "Thailand in detail",
    <>
      The same Global Wind Atlas data at its full 250 m detail, with terrain height and ruggedness from the same source. Rugged means that more
      than 5% of the slopes nearby are steep, where DTU advises caution. Province names and borders are from Natural Earth. Land areas count map points, so they are
      rounded.
    </>,
  ],
  [
    "Real wind farms",
    <>
      Turbine positions and sizes: <Out href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</Out>, ODbL. Reported output:
      Lam Takhong from <Out href="https://www.tdworld.com/renewables/article/21263029/thailand-harnesses-wind-energy-potential">EGAT engineers in T&amp;D World, 2023</Out>;
      Chaiyaphum from the <Out href="https://www.adb.org/sites/default/files/project-documents/48233/48233-001-xarr-en.pdf">Asian Development Bank, 2020</Out>;
      all of Thailand from <Out href="https://www.irena.org/-/media/Files/IRENA/Agency/Statistics/Statistical_Profiles/Asia/Thailand_Asia_RE_SP.pdf">IRENA, 2025</Out>.
      The bank gives “over 120 GWh” for each year and 325 GWh in total. We read that total as 2017 to June 2019, the period of its CO₂ figure; over three full years it would be
      lower. The model uses generic power curves for each size, and the map describes 2008 to 2017, not the years reported.
    </>,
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
  ["Not included", "Noise, grid, and limits on where turbines may stand. The Wind lab and the layout chapter also leave out downtime, electrical losses, air density and hills."],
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
