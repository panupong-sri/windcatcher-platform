import type { ReactNode } from "react";
import { DEFAULT_COSTS } from "@/lib/atlas/lcoe";
import { useLabStore } from "@/lib/atlas/store";
import { SEA_2024 } from "@/lib/atlas/sea";
import { HIGHEST_HUB } from "@/lib/atlas/wind";
import { cn } from "@/lib/utils";
import { ChapterIntro } from "./ui";

function Out({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener" className="text-haze-100 underline underline-offset-2 hover:text-white">
      {children}
    </a>
  );
}

const CC_BY = <Out href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Out>;

type Source = { name: string; href: string; used: ReactNode; changed: ReactNode; terms: ReactNode };

const SOURCES: Source[] = [
  {
    name: "Global Wind Atlas 4, Technical University of Denmark (DTU)",
    href: "https://doi.org/10.11583/DTU.28955267",
    used: "Wind and air density behind the land and sea maps, and the strength of the wind at Huai Bong and Horns Rev in every chapter. Terrain height and steepness in Thailand, and the steep land marks.",
    changed: "Sea and large lakes left out of the land maps, averaged into map cells, and turned into energy with this app's power curves.",
    terms: (
      <>
        {CC_BY}. Method: <Out href="https://doi.org/10.1175/BAMS-D-21-0075.1">Davis et al., 2023</Out>
      </>
    ),
  },
  {
    name: "NASA POWER",
    href: "https://power.larc.nasa.gov/",
    used: "How the wind changes from month to month on the maps: MERRA-2 wind at 50 m, 2001 to 2025.",
    changed: "Only each month's share of the year is used. The level comes from the Global Wind Atlas.",
    terms: <Out href="https://power.larc.nasa.gov/docs/referencing/">Asks for credit</Out>,
  },
  {
    name: "Weather data by Open-Meteo.com",
    href: "https://open-meteo.com/",
    used: "Directions and timing of the wind at Huai Bong and Horns Rev, and any site in the simulator: ECMWF's IFS weather model, 9 km grid, 2021 to 2023. Day and night at eight places: Copernicus ERA5 reanalysis, 2014 to 2023.",
    changed: "At each place every speed is raised by the same share, so its average matches the Global Wind Atlas. Summarised into 16 directions at 70 m for the farm, and into mean speed, steadiness and shear at 100 m for the Wind lab. For day and night, averaged by month and hour. For the Wind lab's months and clock, every hour at 100 m, rounded to 0.15 m/s.",
    terms: CC_BY,
  },
  {
    name: "PyWake, DTU",
    href: "https://topfarm.pages.windenergy.dtu.dk/PyWake/",
    used: "Wake losses in the layout chapter and in “One big or many small?”, all turbine power curves, and the simulator tabs. The Wind lab's own energy sums are checked against it.",
    changed: "Run in advance, and the results stored as tables for this page.",
    terms: (
      <>
        MIT. Pedersen et al. (2023), <Out href="https://doi.org/10.5281/zenodo.6806136">Zenodo</Out>
      </>
    ),
  },
  {
    name: "IRENA (2025), Renewable Power Generation Costs in 2024",
    href: "https://www.irena.org/Publications/2025/Jun/Renewable-Power-Generation-Costs-in-2024",
    used: "Starting values for build cost, running cost and discount rate, on land and at sea.",
    changed: "One world figure is used for every country. Real costs differ.",
    terms: "© IRENA 2025. Single figures quoted",
  },
  {
    name: "NREL, scaling trends for balance-of-system costs",
    href: "https://www.osti.gov/servlets/purl/1837954",
    used: "How build cost changes with turbine size, from 1.5 to 10 MW.",
    changed: "Read off Figure 2 to about one point. Turbine and construction cost are combined, and the slope is carried on below 1.5 MW.",
    terms: "Single figures quoted",
  },
  {
    name: "NREL, Cost of Wind Energy Review: 2024 Edition",
    href: "https://docs.nlr.gov/docs/fy25osti/91775.pdf",
    used: "Each part's share of the build cost on the Financial page, and of the running cost at sea. How much more floating farms cost.",
    changed: "Only the shares are used, from US farms with 3.3 MW turbines on land and 12 MW at sea. The totals come from IRENA.",
    terms: "Single figures quoted",
  },
  {
    name: "Wake decay: DTU's WAsP guidance, and Duc et al. (2019), Wind Energy Science",
    href: "https://wes.copernicus.org/articles/4/287/2019/",
    used: "How fast a Jensen wake widens: 0.075 on land and 0.05 at sea.",
    changed: "None. The Atlas uses the value for land.",
    terms: "Single figures quoted",
  },
  {
    name: "Rosenauer (2014), Investment costs of offshore wind turbines, University of Michigan",
    href: "https://css.umich.edu/sites/default/files/css_doc/CSS14-27.pdf",
    used: "How the cost of fixed foundations at sea grows with water depth.",
    changed: "Only the slope of its monopile trend is used. It fits the prices loosely, and installation is taken to follow the same slope.",
    terms: "Single figures quoted",
  },
  {
    name: "Thailand's wind tariff for 2022 to 2030, Watson Farley & Williams",
    href: "https://www.wfw.com/articles/thailands-5-gw-renewable-ppa-fit-scheme-2022-2030/",
    used: "Starting price on the Financial page: ฿3.1014 per kWh for 25 years.",
    changed: "None.",
    terms: "Single figures quoted",
  },
  {
    name: "Deutsche WindGuard (2025), Kostensituation der Windenergie an Land",
    href: "https://www.windguard.de/files/cto_layout/img/unternehmen/veroeffentlichungen/2025/Kostensituation%20der%20Windenergie%20an%20Land%20%E2%80%93%20Stand%202025.pdf",
    used: "How build cost changes with rotor and tower, and German prices by size.",
    changed: "Only the trends are used, as a share of an average German project. They come from turbines of about 4 to 7 MW.",
    terms: "Single figures quoted",
  },
  {
    name: "Berkeley Lab, Wind Technologies Market Reports for 2014 and 2016",
    href: "https://www.energy.gov/sites/default/files/2017/10/f37/2016_Wind_Technologies_Market_Report_101317.pdf",
    used: "A check on cost by turbine size in real US projects. No figure from them is used.",
    changed: "None.",
    terms: "Not reproduced",
  },
  {
    name: "Country risk premiums, Aswath Damodaran, NYU Stern",
    href: "https://pages.stern.nyu.edu/~adamodar/New_Home_Page/datafile/ctryprem.html",
    used: "Financing by country on the maps and in the cost chart. January 2026 edition.",
    changed: "Two of his figures are combined into one extra rate per country. Only that result is published here.",
    terms: <Out href="https://pages.stern.nyu.edu/~adamodar/New_Home_Page/datahistory.html">Free to use, “no strings attached”</Out>,
  },
  {
    name: "IRENA (2023), The cost of financing for renewable power",
    href: "https://www.irena.org/-/media/Files/IRENA/Agency/Publication/2023/May/IRENA_The_cost_of_financing_renewable_power_2023.pdf",
    used: "The method for turning country risk into a financing cost.",
    changed: "Simplified: no tax and no adjustment for how mature each market is.",
    terms: "Free to use with credit. © IRENA 2023",
  },
  {
    name: "© OpenStreetMap contributors",
    href: "https://www.openstreetmap.org/copyright",
    used: "Positions and sizes of real wind turbines in Thailand.",
    changed: "Grouped into farms. Lam Takhong's missing turbine sizes filled in from published figures.",
    terms: <Out href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL 1.0</Out>,
  },
  {
    name: "EGAT engineers in T&D World (2023)",
    href: "https://www.tdworld.com/renewables/article/21263029/thailand-harnesses-wind-energy-potential",
    used: "Reported capacity factor of Lam Takhong.",
    changed: "None. The article's GWh would give 34% for 2020, not its 31%.",
    terms: "Single figures quoted",
  },
  {
    name: "Asian Development Bank (2020)",
    href: "https://www.adb.org/sites/default/files/project-documents/48233/48233-001-xarr-en.pdf",
    used: "Reported output of Chaiyaphum.",
    changed: "Turned into capacity factor, with our reading of the period (see Known limits).",
    terms: "Single figures quoted",
  },
  {
    name: "IRENA (2025), statistical profile of Thailand",
    href: "https://www.irena.org/-/media/Files/IRENA/Agency/Statistics/Statistical_Profiles/Asia/Thailand_Asia_RE_SP.pdf",
    used: "Reported wind output of all of Thailand.",
    changed: "Turned into capacity factor.",
    terms: "Single figures quoted",
  },
  {
    name: "ETOPO 2022, NOAA National Centers for Environmental Information",
    href: "https://doi.org/10.25921/fd45-gt74",
    used: "Water depth around Thailand and at Horns Rev. Starting depth on Wind Farm Design.",
    changed: "Averaged into map squares from points about 1.9 km apart.",
    terms: "Free to use and share. Not for legal use or navigation",
  },
  {
    name: "Royal Thai Survey Department, published by UN OCHA",
    href: "https://data.humdata.org/dataset/cod-ab-tha",
    used: "Borders and names of Thailand's provinces.",
    changed: "Simplified for drawing. Areas are counted with the full borders.",
    terms: <Out href="https://creativecommons.org/licenses/by/3.0/igo/">CC BY 3.0 IGO</Out>,
  },
  {
    name: "EnergyNumbers.info, with data from the Danish Energy Agency",
    href: "https://energynumbers.info/capacity-factors-at-danish-offshore-wind-farms",
    used: "Real output of the Horns Rev 1 wind farm up to 2018.",
    changed: "None.",
    terms: "Single figures quoted",
  },
  {
    name: "Natural Earth",
    href: "https://www.naturalearthdata.com/",
    used: "Land, lakes, glaciers and country outlines.",
    changed: "Drawn onto the map grids.",
    terms: <Out href="https://www.naturalearthdata.com/about/terms-of-use/">Public domain</Out>,
  },
  {
    name: "MapTiler satellite imagery",
    href: "https://www.maptiler.com/copyright/",
    used: "Background map for choosing a site in the simulator, where it is set up. Not used in the Atlas.",
    changed: "None.",
    terms: (
      <>
        <Out href="https://www.maptiler.com/terms/cloud/">Non-commercial use</Out>. © MapTiler © OpenStreetMap contributors
      </>
    ),
  },
];

type Kind = "source" | "choice" | "estimate" | "adjustable";
type Row = [what: string, value: string, kind: Kind];
const KINDS: Record<Kind, { label: string; note: string; className: string }> = {
  source: { label: "From a source", note: "Taken from published data or a standard model.", className: "border-haze-400 text-haze-100" },
  choice: { label: "Our choice", note: "How we set up the comparison.", className: "border-night-600 text-haze-300" },
  estimate: { label: "Our estimate", note: "Our own judgement, not a market price or measurement.", className: "border-wind-500 text-wind-300" },
  adjustable: { label: "You can change it", note: "Our starting value, with a control on this page.", className: "border-wind-500 bg-wind-500 text-night-950" },
};

const lab = useLabStore.getInitialState();

const GROUPS: { title: string; rows: Row[] }[] = [
  {
    title: "Maps and wind",
    rows: [
      ["Wind period", "Average wind climate of 2008 to 2017, 100 m above the ground.", "source"],
      ["Grid", "One value per 1° cell for the world and per 0.05° (about 5 km) for Thailand. The four zoom regions show every 250 m.", "choice"],
      ["Detail read", "The 250 m wind map is read at about 500 m for the world and in full for Thailand.", "choice"],
      ["Windiest 10%", "The windiest tenth of the land in each cell, whether or not it can be built on.", "adjustable"],
      ["Turbine", "Vestas V80 or the low-wind 3.35 MW, both with the hub at 100 m.", "adjustable"],
      ["Spread of wind speeds", "One combined Weibull distribution for all directions.", "choice"],
      ["Thin air", "Counted as slower wind.", "source"],
      ["Months", "One steadiness value for the whole year. Seasonality is for a V80 on typical land.", "choice"],
      ["Day and night", "Energy of a V80 at 100 m, as a share of each place's own yearly average. Night is 18:00 to 06:00 all year.", "choice"],
      ["Hour of the day", "Solar time, worked out from longitude and rounded to a whole hour. Clocks can differ by an hour or more.", "choice"],
      ["Land left out", "Sea, large lakes, and cells that are mostly ice sheet or glacier.", "choice"],
      ["Steep land", "Marked where more than 5% of the slopes nearby are steep. DTU advises caution there.", "source"],
      ["Land areas in Thailand", "Counted from map points, so they are rounded.", "choice"],
    ],
  },
  {
    title: "Wind at sea",
    rows: [
      ["Squares", "0.05° or about 5.5 km, at least 90% sea, up to 200 km from shore. Each belongs to the nearest coast, which is not a legal border.", "choice"],
      ["Depth limit", "50 m for fixed foundations, the limit the World Bank uses in its studies of wind at sea.", "source"],
      ["Best shallow water", "The windiest square up to 50 m deep and at least 10 km from shore.", "choice"],
      ["Build cost", `$${SEA_2024.capex.toLocaleString("en-US")} per kW, IRENA's 2024 world average for wind at sea.`, "adjustable"],
      ["Running cost", `$${SEA_2024.om} per kW a year, IRENA's 2024 world average.`, "source"],
      ["Interest, lifetime and losses", "The same as on land.", "choice"],
      ["Turbine", "The same machine with a 100 m hub in all three places. Farms at sea now use much bigger ones.", "choice"],
    ],
  },
  {
    title: "Wind lab",
    rows: [
      ["Spread of wind speeds", "Weibull distribution, multiplied by the turbine's power curve.", "source"],
      ["Starting wind", `Huai Bong: ${lab.wind.mean} m/s at 100 m from the Global Wind Atlas, as on the Thailand map. Steadiness ${lab.wind.k} from the weather model.`, "adjustable"],
      ["Wind at other heights", `Power law, with one exponent for the whole year. Starts at ${lab.wind.shear}.`, "adjustable"],
      ["Hub height", `Starts at ${lab.hub} m and goes up to ${HIGHEST_HUB} m. Blade tips stay at least 20 m off the ground.`, "adjustable"],
      [
        "Months and clock",
        "Each hour from 2021 to 2023 keeps its place in the calendar. Its speed is moved to match the average, steadiness and height set by the sliders. Hours are solar time.",
        "choice",
      ],
      ["DTU 10 MW", "A research design, not a product.", "source"],
      [
        "Low-wind 3.35 MW",
        "A generic turbine with a 130 m rotor from PyWake's calculator, also in the simulator. The simulator's IEA 3.35 MW has the same size but a simplified benchmark curve that gives much less energy in weak wind, so it isn't used here.",
        "choice",
      ],
      ["Energy", "Before wakes, downtime and electrical losses.", "choice"],
    ],
  },
  {
    title: "Layout and wakes",
    rows: [
      ["Farm", "16 Vestas V80 turbines: 2 MW, 80 m rotor, 70 m hub.", "choice"],
      ["Layout, spacing and angle", "Starts as a square, 5 rotor diameters apart, with rows running east to west.", "adjustable"],
      ["Land per turbine", "Spacing × spacing, the same for every layout.", "choice"],
      ["Stretched layout", "1.5 times longer one way and 1.5 times shorter the other.", "choice"],
      ["Wake model", "Starts with Jensen, whose wakes widen by 0.075 m for each metre downwind, as WAsP uses on land. All four are fast engineering models.", "adjustable"],
      ["Turbulence", "10% everywhere. Only the Larsen model uses it.", "estimate"],
      ["Steps", "Run for every whole degree of wind direction and every half m/s from 3 to 25 m/s.", "choice"],
      ["Wake drawing", "A close sketch from the same models.", "choice"],
      ["Example winds", "“Two monsoons” and “Even from all sides” are made up to show a pattern. They don't describe a real place.", "choice"],
    ],
  },
  {
    title: "One big or many small",
    rows: [
      ["Same MW", "Farms are within 2% of 10 or 40 MW, and their energy is then scaled to exactly that.", "choice"],
      ["Same land", "One square, with each farm spread evenly over it.", "choice"],
      ["Direction", "Wake loss is averaged over every angle the farm could face, so no layout gains from a lucky one.", "choice"],
      ["Own towers", "Hub heights of the turbine models: 44 m for the V52, 70 m for the V80, 110 m for the low-wind turbine and 119 m for the DTU 10 MW.", "source"],
      ["Wind at the hub", "Power law with each place's own growth with height.", "choice"],
      ["Build cost", `$${DEFAULT_COSTS.capex.toLocaleString("en-US")} per kW, changed by size, rotor and tower. Size follows NREL's model, where a 10 MW turbine costs 31% more per kW than a 2.5 MW one. Rotor and tower follow German prices: 0.2% more for each metre of hub, and 0.7% less for each 10 W/m² of rotor loading.`, "estimate"],
      ["Same money", "Parts of a turbine count, so the budget is spent in full. Each MW makes what it makes in the farm of step 1, wakes included.", "choice"],
      ["Cost of each kWh", `Build cost over ${DEFAULT_COSTS.life} years at ${DEFAULT_COSTS.rate}% above inflation, plus $${DEFAULT_COSTS.om} per kW a year of upkeep for every size. Counts wakes but not downtime or cable losses, so it comes out lower than LCOE on the maps, which take off ${DEFAULT_COSTS.losses}%.`, "estimate"],
    ],
  },
  {
    title: "What moves the cost",
    rows: [
      ["Starting farm", "Vestas V80 turbines on 100 m towers, on the windiest 10% of Thai land, with the same cost and losses as the maps.", "choice"],
      ["Low-wind turbine", "Costs more per kW than the V80, by the estimate used in “One big or many small?”. The maps use one price for both.", "estimate"],
      ["Tower", "80 against 120 m, priced the same way. Steadiness and growth with height are those of Huai Bong.", "estimate"],
      ["Farm angle", "The 16 turbines of the layout chapter at Huai Bong: a square, 5 diameters apart, with the Jensen model.", "choice"],
      ["Financing", "Thailand's rate against the same rate everywhere, as on the maps.", "estimate"],
    ],
  },
  {
    title: "Costs and LCOE",
    rows: [
      ["Build cost", `$${DEFAULT_COSTS.capex.toLocaleString("en-US")} per kW, IRENA's 2024 world average for wind on land.`, "adjustable"],
      ["Running cost", `$${DEFAULT_COSTS.om} per kW a year, IRENA's assumption for most countries outside the OECD.`, "adjustable"],
      ["Discount rate and lifetime", `${DEFAULT_COSTS.rate}% above inflation, and ${DEFAULT_COSTS.life} years.`, "adjustable"],
      ["Losses", `${DEFAULT_COSTS.losses}% for wakes, downtime and cables. This is our assumption.`, "adjustable"],
      ["Country financing", "Adds 70% of a country's default spread and 30% of its equity risk premium to the discount rate, as for a project with 70% debt. Real projects can borrow for more or less.", "estimate"],
      ["Left out", "Tax, subsidies and grid connection beyond the project.", "choice"],
    ],
  },
];

const LIMITS = [
  "The maps compare regions. The wind model is least reliable in steep mountains, where a few peaks get impossible averages of up to 25 m/s.",
  "With the capacity factor of IRENA's average land farm, our method gives 3.8¢ per kWh, against the 3.4¢ it reports.",
  "Months come from a grid of about 50 km, so mountain valleys and coasts may follow a different calendar.",
  "The ECMWF weather model averages over roughly 9 km, so it smooths out ridges. At Huai Bong it gives 5.2 m/s, against 6.3 m/s in the Global Wind Atlas. The Atlas page uses the higher value, because real Thai wind farms make far more than the lower one allows. The simulator pages use the weather model as it is, so they show less energy there.",
  "The day and night charts use ERA5, which averages over roughly 25 km and gives weaker wind at Huai Bong than the Wind lab. They miss local winds such as sea breezes and valley winds. ERA5 also jumps at 10:00 and 22:00 UTC, where its separate 12-hour runs meet.",
  "The Wind lab's months and clock use the same growth with height all day, so a hub far from 100 m misses part of the change between day and night. Three years is a short record. Their total can differ slightly from the lab's capacity factor, which uses a smooth curve of wind speeds.",
  "The wake models assume flat ground and the same wind across the whole farm, and are least reliable closer than about 3 diameters. The spread between the four is a guide to the uncertainty, not its full size.",
  "The simulator steps by 5° and 1 m/s, so its wake losses can differ from this page by a few tenths of a point.",
  "Build cost at sea is one world average for every depth and distance. A first farm in Thailand would probably cost more, and typhoon-proof designs are not considered. With these costs our method gives 8.3¢ per kWh at IRENA's average capacity factor, against the 7.9¢ it reports.",
  "The check against real farms uses generic power curves for each turbine size, and wind from 2008 to 2017, not the years reported.",
  "For Chaiyaphum, the Asian Development Bank gives “over 120 GWh” for each year and 325 GWh in total. We read that total as 2017 to June 2019, the period of its CO₂ figure. Over three full years it would be lower.",
  "The DTU 10 MW is a research design for use at sea. On land it only shows the effect of size, because roads and transport may rule it out. The V52's 44 m tower is short by today's standards.",
  "“One big or many small” leaves out how wind changes across a large rotor. Upkeep costs the same per kW for every size, though fewer machines usually need less.",
  "Build costs by turbine size are estimates, not prices. Sources disagree above 5 MW: NREL's model says a kW gets dearer, German prices don't. The V52 is smaller than any turbine in either study, the DTU 10 MW isn't sold for use on land, and none of the figures are from Thailand.",
  "Noise, grid, and limits on where turbines may stand are not included. The Wind lab and the layout chapter also leave out downtime, electrical losses, air density and hills.",
];

export function SourcesChapter() {
  return (
    <section aria-labelledby="sources" className="border-t border-night-700">
      <div className="mx-auto max-w-[1480px] px-4 py-10 sm:px-6">
        <ChapterIntro id="sources" title="Sources and assumptions">
          Where every number comes from, what we changed, and what we had to assume. The Atlas is for learning and comparing. It isn&apos;t
          investment or engineering advice.
        </ChapterIntro>

        <h3 className="mt-8 text-lg font-semibold text-haze-100">Data and models</h3>
        <table className="mt-3 block w-full border-t border-night-700 text-left text-xs leading-relaxed text-haze-300 lg:table">
          <thead className="hidden text-haze-400 lg:table-header-group">
            <tr>
              {["Source", "Used for", "What we changed", "Terms"].map((h) => (
                <th key={h} scope="col" className="py-2 pr-6 font-normal">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="block lg:table-row-group">
            {SOURCES.map((s) => (
              <tr key={s.name} className="block border-b border-night-700 py-3 align-top lg:table-row lg:border-t lg:border-b-0">
                <th scope="row" className="block pb-1 text-[13px] font-medium lg:table-cell lg:w-1/4 lg:py-3 lg:pr-6">
                  <Out href={s.href}>{s.name}</Out>
                </th>
                <Cell label="Used for">{s.used}</Cell>
                <Cell label="What we changed">{s.changed}</Cell>
                <Cell label="Terms">{s.terms}</Cell>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-10 flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
          <h3 className="text-lg font-semibold text-haze-100">Assumptions</h3>
          <ul className="space-y-1.5 text-xs text-haze-400 sm:flex sm:flex-wrap sm:gap-x-6 sm:space-y-0 sm:gap-y-2">
            {Object.entries(KINDS).map(([k, { note }]) => (
              <li key={k} className="flex items-center gap-2">
                <Tag kind={k as Kind} /> {note}
              </li>
            ))}
          </ul>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {GROUPS.map((g) => (
            <section key={g.title} className="border border-night-700 bg-night-900 p-4 sm:p-5">
              <h4 className="text-[15px] font-semibold text-haze-100">{g.title}</h4>
              <dl className="mt-2 divide-y divide-night-700 text-xs leading-relaxed">
                {g.rows.map(([what, value, kind]) => (
                  <div key={what} className="grid grid-cols-1 gap-x-4 gap-y-1 py-2.5 sm:grid-cols-[150px_minmax(0,1fr)_auto]">
                    <dt className="text-haze-100">{what}</dt>
                    <dd className="text-haze-300">{value}</dd>
                    <dd>
                      <Tag kind={kind} />
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>

        <div className="mt-10 grid grid-cols-1 gap-x-12 gap-y-8 lg:grid-cols-2">
          <div>
            <h3 className="text-lg font-semibold text-haze-100">Known limits</h3>
            <ul className="mt-3 list-disc space-y-2 pl-4 text-xs leading-relaxed text-haze-300">
              {LIMITS.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-lg font-semibold text-haze-100">Notices</h3>
            <div className="mt-3 space-y-2 text-xs leading-relaxed text-haze-300">
              <p>
                Information obtained from the <Out href="https://globalwindatlas.info">Global Wind Atlas version 4.0</Out>, a free, web-based
                application developed, owned and operated by the Technical University of Denmark (DTU) and released in partnership with the World
                Bank Group, using data provided by Vortex and funding from ESMAP.
              </p>
              <p>
                Monthly wind data was obtained from the National Aeronautics and Space Administration (NASA) Langley Research Center&apos;s
                Prediction Of Worldwide Energy Resources (POWER) project funded through the NASA Earth Science Division.
              </p>
              <p>
                Contains modified Copernicus Climate Change Service information 2026. Neither the European Commission nor ECMWF is responsible for
                any use that may be made of the Copernicus information or data it contains.
              </p>
              <p>Borders show who controls an area in practice and are not a statement about any border.</p>
              <p>None of the organisations named here, DTU included, endorses this site.</p>
              <p>
                WindCatcher is open source under the MIT licence. <Out href="/licenses.txt">Licences of the software and typefaces it uses</Out>.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Cell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <td className="block py-0.5 lg:table-cell lg:py-3 lg:pr-6">
      <span className="text-haze-400 lg:hidden">{label}: </span>
      {children}
    </td>
  );
}

function Tag({ kind }: { kind: Kind }) {
  return <span className={cn("inline-block border px-1.5 py-0.5 text-[11px] leading-none whitespace-nowrap", KINDS[kind].className)}>{KINDS[kind].label}</span>;
}
