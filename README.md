# WindCatcher

**Explore where wind power is cheap, see what one turbine would make in a year, design a wind farm, and work out what it costs and earns.**

[Open WindCatcher](https://windcatcher-platform.vercel.app) · [Wiki](https://github.com/panupong-sri/WindCatcher-Platform/wiki) · [Run it locally](#run-it-locally)

[![WindCatcher home page, with Single Turbine, Wind Farm Design, Financial and Wiki](docs/atlas.png)](https://windcatcher-platform.vercel.app)

WindCatcher is a free, open-source web platform for learning about wind power and comparing early designs. It joins an interactive
data atlas, a wind farm simulator built on DTU's [PyWake](https://topfarm.pages.windenergy.dtu.dk/PyWake/), and a project finance model.
It is for students, engineers and anyone curious about wind. You need no account, and your designs stay in your browser.

It is for comparing ideas early on, not for financing a project: see [Accuracy](#accuracy).

## Wind Atlas

The home page tells the story of wind power in seven interactive chapters, from the world map down to the choices inside one farm.

[![World map of wind capacity factor, with the average at each latitude](docs/atlas-world.png)](https://windcatcher-platform.vercel.app/#world)

| Chapter | The question it answers |
|---|---|
| **World** | Where does the wind blow, and does windy always mean cheap? |
| **Thailand** | Which provinces are windy, and does the map match real wind farms? |
| **Sea** | Is the stronger wind at sea worth the higher cost? |
| **One turbine** | Why does a little more wind make much more energy, and when does it come? |
| **Layout and wakes** | How much wind do turbines take from each other, and which way should a farm face? |
| **One big or many small** | For the same power or the same money, which turbine size wins? |
| **What moves the cost** | Which single choice changes the price of a kWh the most? |

Every data source and assumption is listed at the end of the page.

## Key features

### Single Turbine

![Single Turbine results: yearly energy and the wind through the year as a clock](docs/turbine.png)

- Wind for almost any place in the world: three years of hourly weather data, a wind rose and a Weibull fit
- 11 turbines to choose from, or your own power curve
- Yearly energy and capacity factor, corrected for the site's air density
- The year as a clock, plus energy by month and hour
- How the other turbines would do at the same site

### Wind Farm Design

![3D view of the wakes behind a wind farm](docs/wake-3d.png)

- **Optimizer:** give a size in MW and it compares turbines, spacing, layout types and angles, then recommends cheap power on little land
- **Your own site:** use a single point or draw the outline, and see about how many MW it can hold
- **Layout editor:** up to 60 turbines, on a grid or placed by hand, with distances, the substation and cable circuits on the map
- **On land or at sea:** with fixed or floating foundations, depending on water depth
- **Four wake models:** Jensen, Bastankhah-Gaussian, Larsen and IEA37
- **Wake loss** by turbine, month and wind direction
- **Wakes in 2D and 3D:** a wake map, and a 3D volume with flow streaks and section planes

### Financial

![Financial results: IRR, net present value, LCOE, payback and loan cover](docs/financial.png)

- Build cost (CAPEX) and running cost (OPEX) that follow the farm you designed
- Project and owners' IRR, NPV, LCOE, payback and loan cover, in dollars or baht
- Which inputs change the return the most
- An Excel file with live formulas

### Wiki

11 articles explain the data, physics and costs behind each number, and how far to trust them. Read them
[in the app](https://windcatcher-platform.vercel.app/wiki), where the figures are interactive, or on the
[GitHub Wiki](https://github.com/panupong-sri/WindCatcher-Platform/wiki).

## Built with

- **Web:** Next.js 16, React 19, TypeScript, Tailwind CSS 4, three.js, Chart.js, D3 and Leaflet
- **API:** Python, Flask 3, PyWake 2.6, NumPy, SciPy, pandas and xarray
- **Hosting:** one Vercel project for both

## How it works

```
Browser (Next.js, TypeScript)            API (Flask, PyWake)
  site map, forms, charts        ──────▶   /resource     ECMWF IFS weather from Open-Meteo, Weibull fit
  farm layout editor                       /turbines     catalog and custom power curves
  3D wake rendering (three.js)             /simulate     yearly energy with wake losses, and every hour of three years
  saved turbines (localStorage)            /flow-map     wind speed at one height
                                           /flow-volume  wind speed in 3D
                                           /optimize/…   layout search, site limit, spacing study, improvement, model check
                                           /export/…     financial workbook (.xlsx)
```

The API keeps no user data. Designs and custom turbines stay in the visitor's browser.

## Run it locally

You need Node.js 22 (22.12 or newer) and Python 3.11 or newer.

**One click:** open `Start WindCatcher.command` (macOS) or `Start WindCatcher.bat`
(Windows). The first run installs everything.

**By hand:**

```bash
npm ci
cp .env.example .env.local

cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
cp .env.example .env
cd ..

npm run dev:all     # web on http://localhost:3002, API on http://localhost:8082
```

On Windows the Python path is `.venv\Scripts\python`, so start the API with
`cd backend` and `.venv\Scripts\python run.py`, and the web app with `npm run dev`.

**Satellite map:** create a free key at [cloud.maptiler.com](https://cloud.maptiler.com) and set it as
`NEXT_PUBLIC_MAPTILER_KEY` in `.env.local`. In the key's settings, allow only your own site's address. The free plan
covers non-commercial sites and pauses at its monthly limit. Without a key, visitors enter coordinates instead.

**After changing npm packages:** run `npm run licenses` to rebuild `public/licenses.txt`.

**GitHub Wiki:** its pages are made from `components/wiki/articles.tsx`, so change the text there. Then clone
`https://github.com/panupong-sri/WindCatcher-Platform.wiki.git`, run `npm run wiki -- <that folder>`, and commit and push from that folder.
The pictures in its `images/` folder are screenshots: replace them by hand when a figure changes.

**Atlas data:** the files in `public/atlas/` are built by `backend/scripts/build_atlas.py`. Run it with `layouts` and
`sizes` after changing a wake model, and `wiki` and `turbines` too after changing a turbine (a test fails until you do), or with `roses` to fetch the wind roses again.
`world` rebuilds the world map: it reads about 3 GB over the internet for an hour or so, keeps none of it, and writes about 1 MB.
`thailand` rebuilds the Thailand maps and province borders (about 0.2 GB read, 3.5 MB written; needs `npx` to simplify the borders) and `farms` the comparison with real wind farms.
Rerun `world` and `thailand` after changing the V80 or low-wind turbine. All three need `pip install -r requirements-dev.txt`.

**Vercel size:** the API's packages may take up to 5 GB unpacked, with `VERCEL_SUPPORT_LARGE_FUNCTIONS` set (see Deploy). After changing `requirements.txt`, run
`.venv/bin/python scripts/check_size.py` in `backend/`. It was 376 MB in December 2026. The Atlas files don't count towards it.

**Financial model:** `lib/finance/cashflow.ts` and the Excel formulas in `backend/app/services/financial_workbook.py` must
give the same numbers. After changing the model, run `npx vitest run lib/finance -u`, then the backend tests, which recalculate the workbook.

**Checks:** `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, and in `backend/`
`.venv/bin/python -m pytest`.

## Deploy for free

The project is set up to run in one Vercel project. `vercel.json` defines two services: the Next.js site, and the
Flask API under `/api`. Vercel Services is in beta.

1. Create an empty public repository called `windcatcher-platform` on GitHub (no README, licence or .gitignore), then push:

   ```bash
   git remote add origin https://github.com/panupong-sri/windcatcher-platform.git
   git push -u origin main
   ```

2. In Vercel, choose Add New → Project and select the repository. Keep the project root and the detected settings.
3. Add the environment variable `NEXT_PUBLIC_MAPTILER_KEY` with your MapTiler key. Don't set
   `NEXT_PUBLIC_API_BASE_URL`: the site uses `/api` by itself.
4. Add two more environment variables, `VERCEL_SUPPORT_LARGE_FUNCTIONS` and `VERCEL_PYTHON_DISABLE_RUNTIME_INSTALL`, both with
   the value `1`. The Python packages take about 430 MB on Vercel. The first allows a package that large. The second packs
   everything at build time: without it the build still succeeds, but Vercel installs some packages when the API starts, `odfpy`
   (needed by PyWake) fails to install, and every `/api` call returns an error. If you add them later, redeploy.
5. In MapTiler, allow your Vercel address and `localhost`. The key is visible in the browser.

**Wind data limits:** Open-Meteo's free API is for non-commercial use and allows 10,000 calls a day, 5,000 an hour and
600 a minute, counted per IP address. Three years of data for one new site counts as many calls. Hosts such as Vercel
share addresses between customers, so the limit can arrive sooner. The API caches recent sites, lets Vercel's CDN keep
the wind roses, and tells visitors when the limit is reached.

## Accuracy

- Wind comes from ECMWF's IFS weather model (9 km grid) for 2021–2023, not from measurements, so hills, coasts and forests
  near the site are not resolved. Use it to compare sites, not to finance a project.
- Speeds at 10 m and 100 m are extrapolated to hub height with a power law.
- Energy is corrected for the site's mean air density at hub height, from the model's temperature and pressure. Power
  curves are taken to be for standard air (1.225 kg/m³).
- Wakes are an estimate. The default Jensen model uses a wake decay of 0.075 on land and 0.05 at sea; the four models differ by
  2 to 4 points of wake loss for the same farm. Turbulence (assumed 10% on land, 6% at sea) only changes the Larsen model.
- Custom turbines from headline numbers get curves estimated by PyWake, 1 to 10% off in our checks. A maker's table is better.
- Energy is after wakes only. Downtime and electrical losses are taken off on the Financial page.
- All turbines in a farm are the same type, on flat ground.
- On a drawn site the farm size can be left blank. "The most" is then the largest farm under the wake loss limit, up to 60
  turbines, found to within about one turbine.
- The optimizer's costs are estimates by turbine size on land, and by water depth at sea. It ignores terrain, roads, houses, noise and grid
  connection, and the wind classes of the generic turbines are assumptions.

- The Financial page is our own yearly model; PyWake has no cost functions. It starts from world average costs, Thailand's
  wind tariff and assumed loan terms, and leaves out the grid line (until you set it) and, on land, removing the farm at the end.
- Cables are straight lines in circuits up to a set power (`lib/cables.ts`). At sea, one water depth is used for the whole farm,
  it is looked up only around Thailand, and the nearest coast is good to about 1 km. The effect of depth on cost is rough.

## Credits and terms

**Platform:** designed and developed by [Panupong Srisuthankul](https://github.com/panupong-sri). © 2026, [MIT License](LICENSE).

**Simulation engine:** [PyWake](https://topfarm.pages.windenergy.dtu.dk/PyWake/) by DTU Wind, Technical University of Denmark, which also
provides the example turbines. Cite it as Pedersen, M.M., et al. (2023), *PyWake: An open-source wind farm simulation tool*,
[doi:10.5281/zenodo.6806136](https://doi.org/10.5281/zenodo.6806136).

**Wind data:** [Weather data by Open-Meteo.com](https://open-meteo.com/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/),
from ECMWF's IFS weather model and extrapolated to hub height. The Atlas's day and night charts use Copernicus ERA5.

**Atlas maps:** information obtained from the [Global Wind Atlas version 4.0](https://globalwindatlas.info)
([dataset](https://doi.org/10.11583/DTU.28955267), CC BY 4.0), a free, web-based application developed, owned and
operated by the Technical University of Denmark (DTU), released in partnership with the World Bank Group, using data
provided by Vortex and funding from ESMAP. Months from [NASA POWER](https://power.larc.nasa.gov/), costs from
[IRENA](https://www.irena.org/Publications/2025/Jun/Renewable-Power-Generation-Costs-in-2024), country risk premiums from
[Aswath Damodaran](https://pages.stern.nyu.edu/~adamodar/), country borders from
[Natural Earth](https://www.naturalearthdata.com/), and Thai province borders from the Royal Thai Survey Department, published by
[UN OCHA](https://data.humdata.org/dataset/cod-ab-tha) ([CC BY 3.0 IGO](https://creativecommons.org/licenses/by/3.0/igo/), simplified).
Wind farm positions in `public/atlas/farms.json`: [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright),
[ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

Licences of the software and typefaces are in `public/licenses.txt`.

If you publish your own copy:

- Keep the credits above, including the platform developer's copyright and licence.
- Share changes to `farms.json` under the same licence (ODbL).
- MapTiler's free plan is for non-commercial sites only. Keep its credit and logo on the map.
