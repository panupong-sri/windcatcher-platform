# WindCatcher

Read the wind climate anywhere in the world, estimate what one turbine would
produce in a year, then design a wind farm and see how much energy the wakes cost.

![Wake map of a 16-turbine farm](docs/wake-map.png)

## What it does

| Page | Purpose |
|---|---|
| **Atlas** (home) | Where wind is strong and cheap in the world and in Thailand, why a little more wind makes much more energy, and how a farm's layout changes its wake loss |
| **Single Turbine** | Wind rose and Weibull fit for any site, a turbine catalog or your own power curve, yearly energy and capacity factor, the wind and power through the year, and how other turbines would do there |
| **Wind Farm Design** | Finds the cheapest turbine and the layout with the least land for a size in MW, on open land or inside a drawn site, with charts of what spacing, layout type and angle do. Onshore or offshore (fixed or floating). Up to 60 turbines on a grid or placed by hand, the substation and cable circuits on the map, four wake models, wind and power through three real years, wake loss by turbine, month and direction, interactive wake map, and the same wakes as a 3D volume with flow streaks and section planes |
| **Financial** | Build cost (CAPEX), running cost (OPEX), project and owners' IRR, NPV, LCOE, payback and loan cover for the simulated farm on land or at sea, in dollars or baht, with what changes the return most and an Excel file with live formulas |
| **Wiki** | The physics behind each number, with interactive figures |

Single Turbine and Wind Farm Design are laid out as numbered steps. The site and turbine carry over between them.
Financial reads the last farm simulation and keeps only the numbers you change.

![3D wake view](docs/wake-3d.png)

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

[Weather data by Open-Meteo.com](https://open-meteo.com/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/),
from ECMWF's IFS weather model and extrapolated to hub height. The Atlas's day and night charts use Copernicus ERA5. Simulation and example turbines by
[PyWake](https://topfarm.pages.windenergy.dtu.dk/PyWake/), DTU Wind. Licences of the software and typefaces are in
`public/licenses.txt`.

Atlas maps: information obtained from the [Global Wind Atlas version 4.0](https://globalwindatlas.info)
([dataset](https://doi.org/10.11583/DTU.28955267), CC BY 4.0), a free, web-based application developed, owned and
operated by the Technical University of Denmark (DTU), released in partnership with the World Bank Group, using data
provided by Vortex and funding from ESMAP. Months from [NASA POWER](https://power.larc.nasa.gov/), costs from
[IRENA](https://www.irena.org/Publications/2025/Jun/Renewable-Power-Generation-Costs-in-2024), country risk premiums from
[Aswath Damodaran](https://pages.stern.nyu.edu/~adamodar/), country borders from
[Natural Earth](https://www.naturalearthdata.com/), and Thai province borders from the Royal Thai Survey Department, published by
[UN OCHA](https://data.humdata.org/dataset/cod-ab-tha) ([CC BY 3.0 IGO](https://creativecommons.org/licenses/by/3.0/igo/), simplified).
Wind farm positions in `public/atlas/farms.json`: [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright),
[ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

If you publish your own copy:

- Keep the OpenStreetMap credit, and share changes to `farms.json` under the same licence.
- Keep the Global Wind Atlas credit, and don't use DTU's logo or suggest that DTU endorses your copy.
- Keep the PyWake credit and the Open-Meteo link and licence in the footer.
- MapTiler's free plan is for non-commercial sites only. Keep its credit and logo on the map.

MIT License
