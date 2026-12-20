import type { ReactNode } from "react";
import { WikiFormula } from "@/components/wiki/WikiFormula";
import { H3, P, WikiCallout, WikiLink, WikiRefTable, WikiVars } from "@/components/wiki/WikiPrimitives";
import { ShearFigure, WeibullFigure, WindRoseFigure, WindWorkflowDiagram } from "./figures/resource";
import { AepFigure, PowerCurveFigure } from "./figures/turbine";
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
          Open-Meteo doesn&rsquo;t provide turbulence intensity, so WindCatcher uses a fixed default
          (10%) that you can override — clearly an assumption, not a measurement, and one of the bigger
          sources of uncertainty in the wake simulation.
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
          The turbine catalog is a curated set of{" "}
          <a href="https://topfarm.pages.windenergy.dtu.dk/PyWake/" target="_blank" rel="noopener" className="text-blueprint-600 hover:underline">
            PyWake
          </a>{" "}
          reference turbines, chosen because they install cleanly with no extra data files: the Vestas
          V80 (2.0 MW, the Horns Rev 1 workhorse), the smaller Vestas V52 (850 kW), the IEA Task 37
          reference turbine (3.35 MW), and DTU&rsquo;s 10 MW offshore reference design. You can also fit
          a custom turbine from your own datasheet. Saved custom turbines stay in your browser.
        </p>

        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Reading a power curve</h3>
        <p className="text-sm text-ink-600">
          Every turbine&rsquo;s power output is a function of wind speed alone (at a given air density),
          with three characteristic points:
        </p>
        <WikiRefTable
          head={["Point", "Meaning"]}
          rows={[
            ["Cut-in", "Minimum wind speed at which the turbine starts generating — below this, the rotor is feathered/parked"],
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
            ["Jensen (NOJ)", "Top-hat wake — deficit is uniform inside a linearly expanding cone", "Classic, fast, and simple — a solid default for a first pass"],
            ["Bastankhah-Gaussian", "Gaussian (bell-curve) deficit profile across the wake", "Generally better near-wake accuracy than Jensen"],
            ["Larsen (GCL)", "Analytical model from Risø/DTU", "Another widely used industry engineering model"],
            ["IEA37 Simple Gaussian", "Simplified Gaussian model", "From the IEA Task 37 benchmark wind farm studies"],
          ]}
        />
        <WakeModelFigure />
        <WikiCallout variant="tip">
          These four all run standalone with no extra configuration. PyWake also ships models that
          require a separately attached turbulence model (e.g. Niayifar-Gaussian) — left out of this
          catalog to keep the picker simple, not because they&rsquo;re less valid.
        </WikiCallout>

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

        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Capacity factor</h3>
        <WikiFormula tex="CF = \frac{AEP}{P_\text{rated} \times 8760\,\text{h}} \times 100\%" />
        <p className="text-sm text-ink-600">
          The fraction of theoretical maximum continuous output actually achieved. Good onshore sites
          typically run 25–40% capacity factor; offshore sites, with stronger and steadier wind, often
          reach 45–55%.
        </p>

        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Wake loss</h3>
        <WikiFormula tex="\text{Wake loss} = \left(1 - \frac{AEP_\text{with wake}}{AEP_\text{no wake}}\right) \times 100\%" />
        <p className="text-sm text-ink-600">
          Computed both for the whole farm and per turbine — a turbine deep inside a farm, frequently
          downwind of others, shows a much higher wake loss than one on the upwind edge. This is the
          single most useful number for judging whether a layout is packed too tightly.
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
        <WikiCallout variant="info">
          Typical wake losses for a well-spaced onshore farm run 5–15% of the no-wake AEP; tightly packed
          or unusually shaped sites can lose 20%+ for turbines in the most sheltered positions.
        </WikiCallout>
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
          head={["Parameter", "Typical rule of thumb", "Why"]}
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
          prices are not included. Costs are estimates by turbine size for farms on land, and the wind classes of the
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
        ]}
      />
    ),
  },
];
