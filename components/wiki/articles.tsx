import type { ReactNode } from "react";
import { WikiFormula } from "@/components/wiki/WikiFormula";
import { H3, P, Source, WikiCallout, WikiLink, WikiRefTable, WikiVars } from "@/components/wiki/WikiPrimitives";
import { ShearFigure, WeibullFigure, WindRoseFigure, WindWorkflowDiagram } from "./figures/resource";
import { AepFigure, PowerCurveFigure } from "./figures/turbine";
import { FinanceExample } from "./figures/finance";
import { FarmWakeFigure, Wake3DFigure, WakeModelFigure } from "./figures/wake";

export type WikiArticle = {
  id: string;
  title: string;
  tagline: string;
  section: string;
  content: ReactNode;
};

export const WIKI_ARTICLES: WikiArticle[] = [
  {
    id: "w-how-to-use",
    title: "How to Use This Tool",
    tagline: "The design workflow, and what each tab is for.",
    section: "Getting Started",
    content: (
      <>
        <p className="text-sm text-ink-600">
          WindCatcher is organized as a left-to-right design workflow — pin a site, pick a turbine,
          then either check that one turbine&rsquo;s output or lay out a whole farm and simulate wake
          effects between machines.
        </p>
        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Suggested order</h3>
        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-ink-600">
          <li>
            <strong className="text-ink-900">Single Turbine</strong> — pin a location on the map or enter its coordinates, read its wind
            rose and Weibull climatology, pick a turbine (or build a custom one), and get an annual
            energy estimate for one machine.
          </li>
          <li>
            <strong className="text-ink-900">Wind Farm Design</strong> — let the page find the best turbine
            and layout for a size in MW, or place turbines yourself. Choose a wake deficit model, and simulate the whole farm — yearly energy, when
            in the year it comes, and what wakes cost each turbine. Say if the farm is on land or at sea, and place its substation to see the cable route. The last step shows the same wake physics as a
            3D flow field around the farm.
          </li>
          <li>
            <strong className="text-ink-900">Financial</strong> — turn that farm into a build cost, a yearly running
            cost and a return, with a loan and tax, and take the sheets to Excel.
          </li>
        </ol>
        <WindWorkflowDiagram />
        <WikiRefTable
          head={["Tab", "Input", "Output"]}
          rows={[
            ["Single Turbine", "Location, hub height, turbine model", "Wind rose, Weibull fit, annual energy, capacity factor, wind and power through the year, other turbines at the site"],
            ["Wind Farm Design", "Onshore or offshore, farm size in MW or your own layout, site point or outline, substation and grid point, wake model", "Cable route, recommended turbine and layout, sensitivity charts, farm AEP, wind and power through the year, wake loss by turbine, month and direction, wake map, 3D wake volume with streaks and section planes"],
            ["Financial", "The simulated farm, unit costs, price, loan and tax", "CAPEX and OPEX sheets, project and owners' IRR, NPV, LCOE, payback, loan cover, what changes the return, Excel file"],
          ]}
        />
      </>
    ),
  },
  {
    id: "w-wind-climatology",
    title: "Wind Data: Open-Meteo & Wind Rose",
    tagline: "Where the wind climate actually comes from, and how it's turned into a wind rose.",
    section: "Data Sources",
    content: (
      <>
        <p className="text-sm text-ink-600">
          WindCatcher pulls historical hourly wind data from{" "}
          <a href="https://open-meteo.com/en/docs/historical-weather-api" target="_blank" rel="noopener" className="text-blueprint-600 hover:underline">
            Open-Meteo&rsquo;s historical weather archive
          </a>{" "}
          — a free, global weather API. For these years it holds ECMWF&rsquo;s IFS weather model on a 9&nbsp;km grid: model output, not
          measurements at the site. Both wind speed and direction are fetched at 10&nbsp;m and
          100&nbsp;m, for every hour of 2021–2023, together with temperature and air pressure near the ground.
        </p>

        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Extrapolating to hub height</h3>
        <p className="text-sm text-ink-600">
          Wind speed increases with height above ground. The two model levels let WindCatcher fit
          a power-law shear exponent per timestep, then extrapolate to the turbine&rsquo;s actual hub
          height:
        </p>
        <WikiFormula tex="v(h) = v_\text{ref} \left(\frac{h}{h_\text{ref}}\right)^{\alpha}" />
        <WikiVars
          items={[
            { symbol: "v_\\text{ref}", desc: "model wind speed at the 10 m or 100 m reference height" },
            { symbol: "\\alpha", desc: "shear exponent — fit from the 10m/100m pair, clamped to 0.05–0.4 to avoid noisy extrapolation" },
          ]}
        />
        <ShearFigure />

        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Wind rose &amp; Weibull fit</h3>
        <p className="text-sm text-ink-600">
          Every hourly reading is binned into one of 16 compass sectors (22.5° wide) by direction, and a
          Weibull distribution is fit to the wind speeds in each sector independently — this is the wind
          rose you see on the Single Turbine tab, and it&rsquo;s exactly what feeds PyWake&rsquo;s site model:
        </p>
        <WikiFormula tex="f(v) = \frac{k}{a}\left(\frac{v}{a}\right)^{k-1} \exp\left[-\left(\frac{v}{a}\right)^{k}\right]" />
        <WikiVars
          items={[
            { symbol: "a", desc: "Weibull scale parameter (m/s) — roughly the typical wind speed for that sector" },
            { symbol: "k", desc: "Weibull shape parameter — lower k means more variable wind, higher k means more consistently near the average" },
          ]}
        />
        <WeibullFigure />
        <WindRoseFigure />
        <WikiCallout variant="info">
          Wind direction convention throughout WindCatcher is meteorological — 0° is wind blowing{" "}
          <em>from</em> the North, 90° from the East — matching PyWake&rsquo;s own convention.
        </WikiCallout>
        <WikiCallout variant="warn">
          Open-Meteo doesn&rsquo;t provide turbulence intensity, so WindCatcher assumes 10% on land and 6% at sea. Only the Larsen
          wake model uses it. You can change it when that model is chosen.
        </WikiCallout>
        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Reading the year</h3>
        <p className="text-sm text-ink-600">
          After a calculation, both design pages show every day of 2021 to 2023 as a clock: one spoke per day, longer for
          more wind. Turn its hand to choose a month. The rose beside it shows where that month&rsquo;s wind came from, and
          the dashed outline is the whole year. In the roses the <em>area</em> of a petal is its share, not its length, so a
          petal twice as long stands for four times as much.
        </p>
        <p className="mt-2 text-sm text-ink-600">
          The average day comes with a band that holds 8 of every 10 hours. A wide band means the wind is hard to predict
          from the hour alone. Hours are local solar time, so the sun is highest at about 12:00.
        </p>
      </>
    ),
  },
  {
    id: "w-turbine-catalog",
    title: "Turbine Catalog & Power Curves",
    tagline: "What a power curve means, and where the preset turbines come from.",
    section: "Physics",
    content: (
      <>
        <p className="text-sm text-ink-600">
          The catalog holds 11 turbines from{" "}
          <a href="https://topfarm.pages.windenergy.dtu.dk/PyWake/" target="_blank" rel="noopener" className="text-blueprint-600 hover:underline">
            PyWake
          </a>
          , the simulation library of DTU Wind. Four are real or published designs. The other seven have curves that PyWake calculates
          from rotor size and rated power.
        </p>
        <WikiRefTable
          head={["Turbine", "Rotor and hub", "Wind class", "What it is"]}
          rows={[
            ["Vestas V80, 2 MW", "80 m, 70 m", "I", "The turbine of the Horns Rev 1 sea wind farm"],
            ["Vestas V52, 850 kW", "52 m, 44 m", "I", "A small, older turbine"],
            ["DTU 10 MW", "178 m, 119 m", "I", "A published research design for the sea"],
            ["IEA 3.35 MW", "130 m, 110 m", "III", "A research design for layout studies. Never recommended: its simplified curve gives too little energy in weak wind"],
            ["Low-wind 3.35 MW", "130 m, 110 m", "III", "Generic. The same size as the IEA turbine, with a realistic curve"],
            ["Generic 2, 4 and 6 MW, large rotor", "106, 148 and 182 m, on 90, 110 and 125 m towers", "III", "For weak wind"],
            ["Generic 2, 4 and 6 MW, small rotor", "88, 124 and 152 m, on 80, 95 and 110 m towers", "II", "For medium wind"],
          ]}
        />
        <H3>Your own turbine</H3>
        <P>
          Paste the maker&rsquo;s table of wind speed and power if you have it. With only headline numbers, PyWake estimates the curves
          from the rotor, rated power, cut-in and cut-out, so the rated wind speed is a result and not something you enter. We compared such
          estimates with the V80, V52 and DTU curves at a weak and a strong site: yearly energy was 1 to 10% off, usually too high.
        </P>

        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Reading a power curve</h3>
        <p className="text-sm text-ink-600">
          At a given air density, a turbine&rsquo;s power depends on the wind speed. Three speeds matter most:
        </p>
        <WikiRefTable
          head={["Point", "Meaning"]}
          rows={[
            ["Cut-in", "Lowest wind speed at which the turbine makes power"],
            ["Rated", "Wind speed at which the turbine first reaches its rated (maximum) power output"],
            ["Cut-out", "Wind speed above which the turbine shuts down to protect itself from mechanical loads"],
          ]}
        />
        <p className="text-sm text-ink-600">
          Power curves are given for standard air, 1.225&nbsp;kg/m³. Warm or high sites have thinner air, so the same wind
          carries less energy. WindCatcher takes the mean air density at hub height and reads the curve at a corrected speed:
        </p>
        <WikiFormula tex="v_\text{eq} = v \left(\frac{\rho}{1.225}\right)^{1/3}" />
        <p className="text-sm text-ink-600">
          Rated power stays the same: in thin air the turbine only needs a little more wind to reach it.
        </p>
        <p className="text-sm text-ink-600">
          Between rated and cut-out, output holds flat at rated power via pitch control — this is why
          power curves have a distinctive S-curve-then-plateau shape rather than rising forever with
          wind speed.
        </p>

        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Thrust coefficient (Ct)</h3>
        <p className="text-sm text-ink-600">
          Alongside the power curve, every turbine also has a thrust coefficient curve — how much of the
          wind&rsquo;s momentum the rotor extracts at each wind speed. Ct is what actually drives the
          wake deficit models: a turbine extracting more momentum casts a stronger wake behind it.
        </p>
        <PowerCurveFigure />
      </>
    ),
  },
  {
    id: "w-wake-models",
    title: "Wake Deficit Models",
    tagline: "Why turbines downwind of each other produce less — and the four models WindCatcher offers.",
    section: "Physics",
    content: (
      <>
        <p className="text-sm text-ink-600">
          A turbine extracts kinetic energy from the wind, so the air leaving its rotor is slower and
          more turbulent than the free-stream flow — this is the wake. Any turbine placed downwind sees
          reduced wind speed and produces less power. Wake deficit models are the engineering equations
          that predict how much slower, and over what distance the wake recovers.
        </p>
        <WikiRefTable
          head={["Model", "Approach", "Notes"]}
          rows={[
            ["Jensen (NOJ)", "The wake is a cone with the same wind speed all across it", "The oldest and simplest. The default"],
            ["Bastankhah-Gaussian", "A bell curve: slowest in the middle, fading to the sides", "Closer to the measured shape of a wake"],
            ["Larsen (GCL)", "A smooth profile from turbulence theory, by Risø/DTU", "The only one of the four that uses turbulence intensity"],
            ["IEA37 Simple Gaussian", "The bell curve with a fixed starting width", "From the IEA Task 37 layout studies"],
          ]}
        />
        <WakeModelFigure />
        <H3>How fast a wake widens</H3>
        <WikiFormula tex="\frac{\Delta v}{v} = \frac{1 - \sqrt{1 - C_t}}{(1 + 2k\,x/D)^2}" caption="Jensen: share of the wind speed lost, x metres behind a rotor of diameter D" />
        <P>
          The wake decay k decides how soon the wind recovers. WindCatcher uses 0.075 on land, the default of{" "}
          <Source href="https://wasp.dtu.dk/software/wasp/wake-effect-model">DTU&rsquo;s WAsP</Source>, and 0.05 at sea, where the air is calmer
          and wakes last longer. <Source href="https://wes.copernicus.org/articles/4/287/2019/">Duc et al. (2019)</Source> give these two as the usual
          values, and WAsP advises no less than 0.04 at sea. PyWake&rsquo;s own default is 0.1, which gives smaller losses. The other three models keep
          PyWake&rsquo;s settings, on land and at sea.
        </P>
        <H3>Adding wakes together</H3>
        <P>
          A turbine often stands in several wakes at once. Jensen and the two bell-curve models add the losses as the root of the sum of
          squares, so a second wake hurts less than the first. Larsen adds them directly, which makes it stricter for large, dense farms.
        </P>
        <H3>The models disagree</H3>
        <P>
          The same 20 turbines of 3.35 MW, in 4 rows of 5, 7D between rows and 5D within them:
        </P>
        <WikiRefTable
          head={["Site", "Mean wind", "Jensen", "Bastankhah", "Larsen", "IEA37"]}
          rows={[
            ["Huai Bong, on land", "5.2 m/s", "11.3%", "12.3%", "11.5%", "10.2%"],
            ["Gulf of Thailand", "5.3 m/s", "15.4%", "14.7%", "16.1%", "11.8%"],
            ["North Sea, off Denmark", "9.6 m/s", "5.2%", "5.1%", "6.5%", "3.9%"],
          ]}
        />
        <P>
          None of them is the right one everywhere. Treat the gap between them as part of the uncertainty. After choosing a design,
          Wind Farm Design can check your layout with all four.
        </P>
        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">The wake map</h3>
        <p className="text-sm text-ink-600">
          The wake map in Wind Farm Design shows effective wind speed across the whole site for
          a chosen wind direction and speed — this is the same deficit calculation, evaluated on a grid
          instead of just at turbine hub locations, so you can see the wake &ldquo;shadow&rdquo; stretching
          downwind of each machine.
        </p>
      </>
    ),
  },
  {
    id: "w-output-metrics",
    title: "Output Metrics Explained",
    tagline: "What AEP, capacity factor, and wake loss actually mean.",
    section: "Physics",
    content: (
      <>
        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Annual energy production (AEP)</h3>
        <p className="text-sm text-ink-600">
          AEP integrates the turbine&rsquo;s power curve against the Weibull-fit wind speed distribution
          in every direction sector, weighted by how often the wind blows from that sector, then sums
          across a full year of hours:
        </p>
        <WikiFormula tex="AEP = 8760 \sum_{i=1}^{16} p_i \int_0^\infty f_i(v)\, P(v)\, dv" />
        <WikiVars
          items={[
            { symbol: "p_i", desc: "frequency of wind from sector i (from the wind rose)" },
            { symbol: "f_i(v)", desc: "that sector's Weibull wind speed distribution" },
            { symbol: "P(v)", desc: "the turbine's power curve" },
          ]}
        />
        <AepFigure />
        <P>
          In practice the sum runs over every whole degree of wind direction and every whole m/s from 3 to 25, and the curve is read at the
          site&rsquo;s air density. We compared this with the turbine&rsquo;s power in each of 26,000 real hours, for eight turbines at three
          sites. The yearly energy was 0 to 4% lower than from the hours.
        </P>
        <WikiCallout variant="info">
          AEP here is after wakes only. Repairs, cable losses and dirty blades come off later, on the Financial page (8% unless you change it).
        </WikiCallout>

        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Capacity factor</h3>
        <WikiFormula tex="CF = \frac{AEP}{P_\text{rated} \times 8760\,\text{h}} \times 100\%" />
        <p className="text-sm text-ink-600">
          The share of its full power a turbine makes on average. Wind farms on land finished in 2024 reach 34% on average worldwide (IRENA).
          Weak-wind sites such as most of Thailand give less, and a large rotor for the same rated power gives more.
        </p>

        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Wake loss</h3>
        <WikiFormula tex="\text{Wake loss} = \left(1 - \frac{AEP_\text{with wake}}{AEP_\text{no wake}}\right) \times 100\%" />
        <p className="text-sm text-ink-600">
          Computed both for the whole farm and per turbine — a turbine deep inside a farm, frequently
          downwind of others, shows a much higher wake loss than one on the upwind edge. This is the
          clearest sign that a layout is packed too tightly.
        </p>
        <p className="mt-2 text-sm text-ink-600">
          It also changes through the year. Turbines in a line shelter each other only when the wind blows along that
          line, and wakes cost most in medium wind: in strong wind even a slowed turbine still reaches full power. Wind
          Farm Design therefore shows the loss by month and by wind direction.
        </p>
        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Power hour by hour</h3>
        <p className="text-sm text-ink-600">
          The yearly energy comes from the smooth Weibull curve. To show when it comes, the page also works out the power
          of every turbine in each real hour of three years, wakes included. The two totals differ a little, so the
          monthly figures are scaled to match the yearly energy. Daily power is left as it is.
        </p>
      </>
    ),
  },
  {
    id: "w-farm-layout",
    title: "Farm Layout & Turbine Spacing",
    tagline: "Why turbines can't be packed arbitrarily close together.",
    section: "Layout & Geometry",
    content: (
      <>
        <p className="text-sm text-ink-600">
          Spacing is expressed in multiples of rotor diameter (D) rather than metres, since the right
          spacing scales with turbine size, not a fixed distance. The Wind Farm Design tab&rsquo;s grid
          generator uses three parameters:
        </p>
        <WikiRefTable
          head={["Parameter", "Common starting point", "Why"]}
          rows={[
            ["Row spacing (downwind)", "5–9 D", "Gives the wake room to recover in speed before the next row"],
            ["Column spacing (crosswind)", "3–5 D", "Limits sideways wake overlap between neighbouring turbines"],
            ["Row stagger", "Optional, in D", "Offsetting alternating rows can reduce direct wake alignment for a dominant wind direction"],
          ]}
        />
        <FarmWakeFigure />
        <H3>Cables and the substation</H3>
        <P>
          One cable carries only so much power, so turbines are split into circuits that each run back to the substation. The
          page starts with a cable from every turbine and keeps joining turbines where that saves the most, until no circuit
          can grow without passing the limit (the Esau&ndash;Williams method). The result is close to the shortest route, but not always the shortest.
        </P>
        <P>
          The limits of 30 MW on land and 40 MW at sea are our assumptions for 33 and 66 kV cables. The substation starts where the farm needs
          the least cable. Lines are straight, may cross, and ignore roads, slopes and the seabed. Moving the substation
          doesn&rsquo;t change the wakes, so there is no need to simulate again.
        </P>
        <WikiCallout variant="tip">
          Tighter spacing fits more nameplate capacity onto a given site but increases wake loss — the
          Wind Farm Design tab lets you feel that trade-off directly: pack turbines closer, re-simulate,
          and watch farm AEP and wake loss move in opposite directions.
        </WikiCallout>
        <WikiCallout variant="warn">
          Layouts are capped at 60 turbines per simulation, to keep the wake calculation (run across a
          full wind speed × direction sweep) fast enough for an interactive &ldquo;Simulate&rdquo; button.
        </WikiCallout>
      </>
    ),
  },
  {
    id: "w-farm-optimizer",
    title: "How the Farm Optimizer Chooses",
    tagline: "What “the best design” means here, how it is searched, and what it leaves out.",
    section: "Layout & Geometry",
    content: (
      <>
        <P>
          Give Wind Farm Design a size in MW and it compares turbines and layouts for your site. Choose a single
          point if land is no limit, or draw the site as a polygon if it is.
        </P>
        <H3>The rule</H3>
        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-ink-600">
          <li>For each turbine, take the layout that needs the least land while its wake loss stays under your limit (8% unless you change it).</li>
          <li>Across turbines, take the lowest cost per kWh after wakes. If others come within 2% of it, take the one that needs the least land.</li>
          <li>Leave out turbines that are not built for the site&rsquo;s wind, miss your MW by more than 10%, or need more than 60 machines.</li>
        </ol>
        <H3>The search</H3>
        <WikiRefTable
          head={["Choice", "What is tried"]}
          rows={[
            ["Layout type", "Square, staggered, two stretched grids with rows 1.5 and 2 times further apart, and a single row"],
            ["Spacing", "3D to 10D in steps of 0.5D. It is the side of the square of land each turbine gets"],
            ["Angle, open land", "Every degree"],
            ["Angle, drawn site", "Every 5°. A quick formula ranks them, and the wake model decides between the best five"],
            ["Position, drawn site", "The grid is shifted, and if too many turbines fit, those furthest from the middle are dropped"],
          ]}
        />
        <P>
          On a drawn site not every angle gets a full calculation. We tried all 36 angles in full for 33 layouts: the angle the search picked
          lost 0.03 points more than the best one on average, and 0.4 at worst. The result is a very good layout, not a proven best one.
        </P>
        <H3>What power costs here</H3>
        <WikiFormula tex="c = \frac{CAPEX \cdot \dfrac{r}{1-(1+r)^{-n}} + OPEX}{E}" caption="Cost per kWh: the build cost spread over n years at discount rate r, plus a year's upkeep, over a year's energy after wakes" />
        <P>
          On land the build cost per kW changes with the turbine&rsquo;s size, rotor and tower. At sea it changes with water depth, and every size
          costs the same per kW, because the size study covers land only. This cost is for comparing designs. It uses average amounts of cable and road,
          no price rises and no other losses, so <WikiLink to="/financial">Financial</WikiLink>, which prices the real layout, shows a higher one.
        </P>
        <H3>Land used</H3>
        <P>
          Land is the outline around the outer turbines plus a setback, 1.1 times the tip height unless you change it.
          In a drawn site it is cut at the site&rsquo;s edge. The results show the same number for the layout you
          simulate. Most of this land stays free for farming: foundations and roads take only a small part. A single row scores very well on this measure but can be
          kilometres long, so on open land the longest side may be at most 3 times the shortest.
        </P>
        <H3>How many MW a site can hold</H3>
        <P>
          On a drawn site you can leave the farm size blank. There is no single most: turbines can stand 3D apart, but
          so close they lose a lot of energy to each other. The page therefore looks for the largest farm that stays
          under your wake loss limit, for each turbine. It then recommends the one that makes the most energy a year,
          or the cheaper power if two come within 2%. The turbine with the most MW is not always the same one.
        </P>
        <P>
          If you do give a size, the page still says how much the site could hold. Read it as &ldquo;about&rdquo;:
          loss does not rise evenly with the number of turbines, so the answer can be one turbine off. Roads, houses,
          noise and the grid connection usually lower it further. The page stops at 60 turbines.
        </P>
        <H3>Reading the distances</H3>
        <P>
          Distances run from turbine centre to turbine centre, in metres and then in rotor diameters, such as 525 m
          (3.0D). In the layout editor, turn on Distances to see them between neighbours and along the site outline, or
          click a turbine to measure from it to all others and to the site&rsquo;s edge.
        </P>
        <H3>Moving turbines one by one</H3>
        <P>
          After a regular grid is chosen, the page can move one turbine at a time and keep each move that makes more
          energy. Turbines stay 3D apart and inside the farm&rsquo;s outline. The gain is real in the model, but it
          leans on one wind rose and one wake model, so check it with all four models on the same step.
        </P>
        <WikiRefTable
          head={["Wind class", "Highest mean wind at hub height"]}
          rows={[["I", "10 m/s"], ["II", "8.5 m/s"], ["III", "7.5 m/s"]]}
        />
        <WikiCallout variant="warn">
          Turbines closer than about 5D wear out faster in each other&rsquo;s wakes. That is not calculated, so the
          turbine maker must approve a close spacing. The whole site gets the wind of one point. Hills, roads, houses, noise limits, grid connection and land
          prices are not included. The wind classes of the
          generic turbines are our assumption. Use the result to compare designs, not to buy turbines.
        </WikiCallout>
        <P>
          See also <WikiLink to="w-farm-layout">Farm Layout &amp; Turbine Spacing</WikiLink> and{" "}
          <WikiLink to="/farm">Wind Farm Design</WikiLink>.
        </P>
      </>
    ),
  },
  {
    id: "w-3d-view",
    title: "The 3D Wake Visualization",
    tagline: "How the 3D wakes in the last step of Wind Farm Design actually work.",
    section: "Layout & Geometry",
    content: (
      <>
        <p className="text-sm text-ink-600">
          The last step of Wind Farm Design renders the same wake deficit field as the 2D heatmap, but as a true 3D volume
          around the farm rather than a flat slice — the effective wind speed is sampled on a grid
          spanning the full site footprint and height range, then rendered with GPU raymarching so you
          can see the wake&rsquo;s shape from any angle.
        </p>
        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">What you&rsquo;re looking at</h3>
        <WikiRefTable
          head={["Element", "Meaning"]}
          rows={[
            ["Volumetric haze", "Effective wind speed at every point in the 3D grid — darker/denser where the wake deficit is largest"],
            ["Section planes", "A 2D cross-section through the volume at a chosen height or downwind distance, for a cleaner read at one plane"],
            ["Wind streaks", "Tracer particles advected through the flow field, showing the wake's downwind path and recovery"],
            ["Turbine spin speed", "Each turbine's rotor spins at a rate sampled from its own local wake-affected wind speed, not the free-stream speed"],
          ]}
        />
        <Wake3DFigure />
        <WikiCallout variant="info">
          This is the same PyWake simulation as the results and the 2D wake map — the 3D view doesn&rsquo;t
          change the physics, only how the deficit field is displayed.
        </WikiCallout>
      </>
    ),
  },
  {
    id: "w-finance",
    title: "Costs and Returns",
    tagline: "How the Financial page turns a farm design into an IRR.",
    section: "Finance",
    content: (
      <>
        <P>
          PyWake gives the farm&rsquo;s yearly energy after wakes. It knows nothing about money, so the rest is
          WindCatcher&rsquo;s own yearly cash flow: everything is built in year 0 and sold from year 1.
        </P>
        <H3>Energy sold</H3>
        <WikiFormula tex="E_y = AEP\,(1-\ell)\,(1-z\,\sigma)\,(1-a)^{\,y-1}" caption="Energy sold in year y" />
        <WikiVars
          items={[
            { symbol: "\\ell", desc: "Other losses: repairs, cables, dirty blades" },
            { symbol: "\\sigma", desc: "Uncertainty of the yearly energy" },
            { symbol: "z", desc: "0 for P50, 0.67 for P75, 1.28 for P90" },
            { symbol: "a", desc: "Energy lost to ageing each year" },
          ]}
        />
        <H3>Build and running cost</H3>
        <P>
          Both totals start from IRENA&rsquo;s averages for 2024, the same as on Wind Farm Design. NREL&rsquo;s reference wind farms
          (2024 edition) give each part&rsquo;s share of the build cost. On land the build cost is adjusted for turbine size, and the split of
          the running cost is our own estimate.
        </P>
        <WikiRefTable
          head={["Part", "Grows with"]}
          rows={[
            ["Turbine, transport, foundation, installation, service", "Number of turbines"],
            ["Cables between turbines", "Length of the circuits on the map"],
            ["Roads (on land)", "Length of the shortest network between turbines, plus 7D to the road outside"],
            ["Line to the grid (on land)", "Its length, at our own rough $150,000 per km"],
            ["Export cables (at sea)", "Distance to shore, times one cable for every 300 MW"],
            ["Substation, development, management, finance, insurance, sea lease", "MW"],
            ["Land rent (on land)", "Area of the farm with its setback"],
          ]}
        />
        <P>
          Roads, cables and land match the average at 7 rotor diameters per turbine, which is our assumption. A wider farm
          loses less to wakes but pays more here.
        </P>
        <H3>Farms at sea</H3>
        <P>
          IRENA&rsquo;s 2024 average at sea is $2,852 per kW to build and $102 per kW a year to run, against $1,041 and $38 here on land.
          Foundations, subsea cables, the platform for the substation and work from ships make the difference. Turbines stand on the seabed down
          to 60 m. In deeper water they float, which costs 36% more to build in NREL&rsquo;s study, but 20% less to run.
        </P>
        <WikiFormula tex="f = e^{\,0.0182\,(d-34)}" caption="What water depth d, in metres, does to the cost of fixed foundations and their installation" />
        <P>
          The formula is a fit to monopile prices by E. Rosenauer (University of Michigan, 2014) and is 1 at NREL&rsquo;s depth of 34 m. The
          prices scatter widely, and an older European study found a steeper rise, so treat the effect of depth as rough. All turbine sizes
          cost the same per kW at sea, because the size study covers land only.
        </P>
        <P>
          A small farm near the coast can skip the platform: choose the substation on shore, and the circuits run straight to land.
        </P>
        <H3>An example</H3>
        <P>The page&rsquo;s own calculation for a farm of about 30 MW, with every starting value left alone.</P>
        <FinanceExample />
        <H3>Where the starting values come from</H3>
        <WikiRefTable
          head={["Value", "Start", "Source"]}
          rows={[
            ["Price", "฿3.1014 per kWh, fixed", "Thailand's wind tariff for 2022 to 2030, made for land. We found none for the sea"],
            ["Power Development Fund", "฿0.01 per kWh", "A news report. Check it with the regulator (ERC)"],
            ["Tax", "20%, after 8 years without", "Thailand's company tax, and what BOI promotion can give. Check the current notice"],
            ["Loan", "70% at 5.5% for 15 years", "Our assumption"],
            ["Other losses and ageing", "8%, then 0.5% a year", "Our assumption, used at sea too, where repairs take longer"],
            ["Uncertainty", "10%", "Our assumption. It only matters for P75 and P90"],
            ["Inflation, exchange rate", "2%, ฿34 to the dollar", "Our assumption"],
          ]}
        />
        <H3>Returns</H3>
        <WikiFormula tex="0 = \sum_{y=0}^{N} \frac{CF_y}{(1+IRR)^y}" caption="The IRR is the yearly rate at which money out equals money back" />
        <WikiRefTable
          head={["Result", "Meaning"]}
          rows={[
            ["Project IRR", "Return on the whole build cost, as if there were no loan. Shown before and after tax"],
            ["Owners' IRR", "Return on the owners' own money, after the loan payments and tax. Also called equity IRR"],
            ["NPV", "What the project adds in today's money above the return you want, after tax"],
            ["LCOE", "The flat price that covers all costs before tax, including inflation"],
            ["Loan cover (DSCR)", "Cash of a year over that year's loan payment. Below 1, the farm can't pay"],
          ]}
        />
        <P>
          All money includes inflation, because Thailand&rsquo;s wind tariff stays at ฿3.1014 per kWh for 25 years while running
          costs rise. Tax is paid on income less running cost, loan interest and an equal yearly write-off of the build cost.
          Past losses lower later tax.
        </P>
        <WikiCallout variant="warn">
          An early estimate, not financial advice. Left out: the line to the grid until you set it, taking a farm on land
          down at the end, carbon credits, cash within a year, Thailand&rsquo;s 5-year limit on using past tax losses, and the
          limit on the BOI tax holiday (up to the amount invested). Loan terms, losses and write-off time are our
          assumptions.
        </WikiCallout>
        <P>
          See also <WikiLink to="w-farm-optimizer">the farm optimizer</WikiLink> and <WikiLink to="/financial">Financial</WikiLink>.
        </P>
      </>
    ),
  },
  {
    id: "w-trust",
    title: "How Far to Trust the Numbers",
    tagline: "What was checked, what was not, and what is left out.",
    section: "Reference",
    content: (
      <>
        <P>
          WindCatcher is for comparing sites and designs early on. It is not a replacement for a year of wind measurements, a licensed
          energy study or quotes from makers.
        </P>
        <H3>What we checked</H3>
        <WikiRefTable
          head={["Part", "Compared with", "Result"]}
          rows={[
            ["Yearly energy", "Power in 26,000 real hours, 8 turbines at 3 sites", "0 to 4% lower than the hours"],
            ["Custom turbines from headline numbers", "Curves of 3 real turbines at 2 sites", "1 to 10% off, usually too high"],
            ["Best angle, open land", "Turning the farm and simulating it again", "The same"],
            ["Best angle, drawn site", "All 36 angles in full, 33 layouts", "0.03 points of wake loss off on average, 0.4 at worst"],
            ["Project IRR, owners' IRR and loan cover", "The cash flow written a second time, 5 farms", "The same"],
            ["Excel file", "Its formulas, recalculated in our tests", "The same as the page"],
          ]}
        />
        <H3>What we did not check</H3>
        <P>
          We have not compared a simulated farm with its measured production. The Atlas does set its wind map beside the output of real Thai farms, and at some of
          them it is far off. The wake models disagree by 2 to 4 points for the same farm, as the
          table in <WikiLink to="w-wake-models">Wake Deficit Models</WikiLink> shows.
        </P>
        <H3>The largest unknowns</H3>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-600">
          <li>The wind. It comes from a weather model with 9 km cells and three years of data. Hills, coasts and forests near the site are not seen. Power grows with about the cube of the wind speed below rated, so a small error in wind is a large one in energy.</li>
          <li>The whole farm gets the wind of one point, on flat ground.</li>
          <li>Build costs are world averages, not Thai quotes. At sea the effect of depth is rough.</li>
          <li>The price at sea. We found no Thai tariff for it.</li>
          <li>Roads, houses, noise, shipping, nature areas and grid capacity are not checked.</li>
          <li>Wear from wakes when turbines stand closer than about 5D.</li>
        </ul>
        <P>
          The Atlas lists every data source and its licence under <WikiLink to="/#sources">Sources</WikiLink>.
        </P>
      </>
    ),
  },
  {
    id: "w-glossary",
    title: "Glossary",
    tagline: "Quick reference for terms used throughout WindCatcher.",
    section: "Reference",
    content: (
      <WikiRefTable
        head={["Term", "Meaning"]}
        rows={[
          ["Hub height", "Height of the turbine's rotor centre above ground — the height wind speed is extrapolated to"],
          ["Weibull A / k", "Scale and shape parameters of the fitted wind speed distribution for a direction sector"],
          ["Shear exponent (α)", "How quickly wind speed increases with height — fit from the 10m/100m data pair"],
          ["Ct", "Thrust coefficient — the fraction of wind momentum the rotor extracts, which drives wake strength"],
          ["Wake deficit", "The reduction in wind speed downwind of a turbine, caused by energy extraction"],
          ["AEP", "Annual energy production — total expected energy output over one year"],
          ["Capacity factor", "AEP ÷ (rated power × 8760 h) — how much of the theoretical maximum was actually achieved"],
          ["Wake loss", "AEP lost to wake effects, versus the no-wake (free-stream) AEP"],
          ["Wake decay (k)", "How fast a Jensen wake widens and recovers: 0.075 on land, 0.05 at sea"],
          ["Turbulence intensity", "How gusty the wind is: the spread of its speed over its mean. Used by the Larsen model only"],
          ["D", "Rotor diameter. 5D between turbines means five rotor diameters"],
          ["Setback", "Distance kept between the turbines and the edge of the site"],
          ["Wind class", "IEC rating of the wind a turbine is built for, from I (strong) to III (weak)"],
          ["Circuit", "A group of turbines on one cable to the substation, up to a set MW"],
          ["Substation", "Where the circuits meet and the voltage is raised for the grid"],
          ["Export cable", "Subsea cable from an offshore substation to the shore"],
          ["Fixed and floating", "Foundations standing on the seabed, here down to 60 m, or anchored platforms in deeper water"],
          ["CAPEX", "Build cost, paid once"],
          ["OPEX", "Running cost, paid every year"],
          ["IRR", "Yearly return at which money out equals money back. For the whole project, or for the owners after the loan"],
          ["NPV", "What a project adds in today's money above the return you want"],
          ["LCOE", "The flat price per kWh that covers all costs"],
          ["DSCR", "Loan cover: the cash of a year over the loan payment due that year"],
          ["P50, P75, P90", "Yearly energy that is passed with a chance of 50, 75 or 90%"],
        ]}
      />
    ),
  },
];
