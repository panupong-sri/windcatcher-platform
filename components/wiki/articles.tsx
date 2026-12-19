import type { ReactNode } from "react";
import { WikiFormula } from "@/components/wiki/WikiFormula";
import { WikiVars, WikiRefTable, WikiCallout } from "@/components/wiki/WikiPrimitives";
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
            <strong className="text-ink-900">Wind Farm Design</strong> — place multiple turbines of
            that same type, choose a wake deficit model, and simulate the whole farm — AEP, per-turbine
            wake loss, and an interactive wake heatmap.
          </li>
          <li>
            <strong className="text-ink-900">3D View</strong> — a volumetric render of the same wake
            physics, so you can see the deficit as a real 3D flow field around the farm rather than a
            flat map.
          </li>
        </ol>
        <WindWorkflowDiagram />
        <WikiRefTable
          head={["Tab", "Input", "Output"]}
          rows={[
            ["Single Turbine", "Location, hub height, turbine model", "Wind rose, Weibull fit, annual energy, capacity factor"],
            ["Wind Farm Design", "Turbine layout, wake model", "Farm AEP, per-turbine wake loss, wake heatmap"],
            ["3D View", "Same farm layout + wake model", "Raymarched 3D wake volume, wind streaks, section planes"],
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
          WindCatcher pulls real historical hourly wind data from{" "}
          <a href="https://open-meteo.com/en/docs/historical-weather-api" target="_blank" rel="noopener" className="text-blueprint-600 hover:underline">
            Open-Meteo&rsquo;s ERA5 reanalysis archive
          </a>{" "}
          — a free, global weather API. Both wind speed and direction are fetched at 10&nbsp;m and
          100&nbsp;m, for every hour of 2021–2023.
        </p>

        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Extrapolating to hub height</h3>
        <p className="text-sm text-ink-600">
          Wind speed increases with height above ground. The two measurement levels let WindCatcher fit
          a power-law shear exponent per timestep, then extrapolate to the turbine&rsquo;s actual hub
          height:
        </p>
        <WikiFormula tex="v(h) = v_\text{ref} \left(\frac{h}{h_\text{ref}}\right)^{\alpha}" />
        <WikiVars
          items={[
            { symbol: "v_\\text{ref}", desc: "reanalysis wind speed at the 10 m or 100 m reference height" },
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
          The Wind Farm Design tab&rsquo;s heatmap shows effective wind speed across the whole site for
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
    id: "w-3d-view",
    title: "The 3D Wake Visualization",
    tagline: "How the volumetric wake render in the 3D View tab actually works.",
    section: "Layout & Geometry",
    content: (
      <>
        <p className="text-sm text-ink-600">
          The 3D View tab renders the same wake deficit field as the 2D heatmap, but as a true 3D volume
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
          This is the same PyWake simulation result as the Wind Farm Design tab — the 3D view doesn&rsquo;t
          change the physics, only how the deficit field is displayed.
        </WikiCallout>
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
