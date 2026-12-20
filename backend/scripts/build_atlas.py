"""Builds the fixed data files behind the Wind Atlas page (public/atlas/).

    .venv/bin/python scripts/build_atlas.py layouts   # PyWake runs, no internet
    .venv/bin/python scripts/build_atlas.py sizes     # PyWake runs, no internet
    .venv/bin/python scripts/build_atlas.py wiki      # custom turbine curves, for the Wiki
    .venv/bin/python scripts/build_atlas.py turbines  # preset power curves
    .venv/bin/python scripts/build_atlas.py roses     # wind roses from Open-Meteo, after sea
    .venv/bin/python scripts/build_atlas.py daily     # day and night from Open-Meteo, 5 minutes
    .venv/bin/python scripts/build_atlas.py hours     # three years of hours from Open-Meteo
    .venv/bin/python scripts/build_atlas.py world     # reads about 3 GB, stores 1 MB
    .venv/bin/python scripts/build_atlas.py thailand  # reads about 0.2 GB, stores 3 MB
    .venv/bin/python scripts/build_atlas.py farms     # real Thai wind farms
    .venv/bin/python scripts/build_atlas.py sea       # seas around Thailand, after farms

Rerun `layouts` and `sizes` after changing a wake model or the turbine presets, and
`wiki`, `turbines`, `daily`, `world`, `thailand` and `sea` after changing the presets;
tests/test_atlas.py fails while a file is out of date. The last four need requirements-dev.txt.
"""
import argparse
import base64
import json
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd
import requests

sys.path[:0] = [str(Path(__file__).resolve().parents[1]), str(Path(__file__).resolve().parent)]

from app.services import pywake_calc, wind_resource, wind_turbines  # noqa: E402

from py_wake.flow_map import Points  # noqa: E402
from py_wake.wind_turbines.generic_wind_turbines import GenericWindTurbine  # noqa: E402

OUT = Path(__file__).resolve().parents[2] / 'public' / 'atlas'

TURBINE = 'V80'
TI = 0.10
# Steps of 1 m/s would miss up to 0.4 points of loss where winds are light.
WS = np.arange(3, 25.01, 0.5)
# Every layout looks the same turned by 180 degrees, so half a circle is enough.
DIRS = np.arange(180)
SPACINGS = [3, 4, 5, 6, 7, 8, 9]
STRETCH = 1.5
# Wind speed of the wake drawing.
MAP_WS = 9.0


def layout_points(layout, spacing):
    """16 turbines around (0, 0), in rotor diameters: x east, y north. Each
    layout gives a turbine the same land, spacing x spacing."""
    rows, cols, dx, dy, shift = {
        'square': (4, 4, 1, 1, 0),
        'staggered': (4, 4, 1, 1, 0.5),
        'stretched': (4, 4, STRETCH, 1 / STRETCH, 0),
        'row': (1, 16, 1, 1, 0),
    }[layout]
    points = np.array([(c * dx + (r % 2) * shift, r * dy) for r in range(rows) for c in range(cols)], dtype=float)
    return (points - points.mean(axis=0)) * spacing


LAYOUTS = ['square', 'staggered', 'stretched', 'row']


def any_site():
    return pywake_calc.build_site({'sectors': [{'freqPct': 100, 'weibullA': 9, 'weibullK': 2}]}, ti=TI)


def loss_table(model, layout, spacing):
    """Share of the farm's power lost to wakes, by [direction][speed]."""
    wt = wind_turbines.build_preset_turbine(TURBINE)
    x, y = (layout_points(layout, spacing) * float(wt.diameter())).T
    sim = pywake_calc.build_wf_model(model, any_site(), wt)(x, y, wd=DIRS, ws=WS)
    power = sim.Power.values.sum(axis=0)
    free = np.maximum(wt.power(WS.astype(float)) * len(x), 1e-9)
    return np.clip(1 - power / free, 0, 1)


def wake_axes():
    """Distances behind and beside a turbine, in diameters. Squared steps put
    the detail close to the rotor."""
    return (np.arange(96) / 95) ** 2 * 160, (np.arange(72) / 71) ** 2 * 24


def wake_table(model):
    """Share of wind speed lost behind one turbine, by [behind][beside]."""
    wt = wind_turbines.build_preset_turbine(TURBINE)
    d = float(wt.diameter())
    behind, beside = wake_axes()
    X, Y = np.meshgrid(behind * d, beside * d, indexing='ij')
    sim = pywake_calc.build_wf_model(model, any_site(), wt)([0.0], [0.0], wd=[270], ws=[MAP_WS])
    field = sim.flow_map(Points(X.ravel(), Y.ravel(), np.full(X.size, float(wt.hub_height())))).WS_eff.values
    deficit = 1 - np.asarray(field).reshape(X.shape) / MAP_WS
    # The models say nothing about the rotor itself.
    deficit[0] = deficit[1]
    return np.clip(np.nan_to_num(deficit), 0, 1)


def pack(values):
    """0 to 1 as one byte each."""
    return base64.b64encode(np.round(np.asarray(values) * 255).astype(np.uint8).tobytes()).decode('ascii')


def write(name, data):
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / name
    path.write_text(json.dumps(data, separators=(',', ':'), ensure_ascii=False) + '\n')
    print(f'{path.name}: {path.stat().st_size / 1024:.0f} KB')


def build_layouts():
    wt = wind_turbines.build_preset_turbine(TURBINE)
    behind, beside = wake_axes()
    write('layouts.json', {
        'turbine': {
            'name': 'Vestas V80',
            'ratedKw': 2000,
            'diameter': float(wt.diameter()),
            'hubHeight': float(wt.hub_height()),
            'powerKw': np.round(wt.power(WS.astype(float)) / 1000, 1).tolist(),
        },
        'count': 16,
        'ti': TI,
        'ws': WS.tolist(),
        'directions': len(DIRS),
        'spacings': SPACINGS,
        'points': {name: np.round(layout_points(name, 1), 4).tolist() for name in LAYOUTS},
        'loss': {model: {name: pack([loss_table(model, name, s) for s in SPACINGS]) for name in LAYOUTS}
                 for model in pywake_calc.WAKE_MODELS},
        'wake': {
            'ws': MAP_WS,
            'behind': [len(behind), float(behind[-1])],
            'beside': [len(beside), float(beside[-1])],
            'deficit': {model: pack(wake_table(model)) for model in pywake_calc.WAKE_MODELS},
        },
    })


# One big or many small: farms of nearly the same MW, as turbines per row.
SIZE_FARMS = {
    10: {'DTU10MW': [1], 'LOWWIND': [1, 2], 'V80': [2, 1, 2], 'V52': [3, 3, 3, 3]},
    40: {'DTU10MW': [2, 2], 'LOWWIND': [3, 3, 3, 3], 'V80': [4, 4, 4, 4, 4], 'V52': [7, 7, 6, 7, 7, 6, 7]},
}
# MW per km2, which sets the land.
SIZE_DENSITIES = [10, 5, 3]


def spread(rows):
    """Turbines spread evenly over a square of side 1."""
    return np.array([((c + 0.5) / n, (r + 0.5) / len(rows)) for r, n in enumerate(rows) for c in range(n)])


def size_loss(model, name, mw, density):
    """Share of power lost to wakes by wind speed, averaged over every wind
    direction, so no farm gains from a lucky angle."""
    wt = wind_turbines.build_preset_turbine(name)
    x, y = (spread(SIZE_FARMS[mw][name]) * 1000 * np.sqrt(mw / density)).T
    sim = pywake_calc.build_wf_model(model, any_site(), wt)(x, y, wd=np.arange(360), ws=WS)
    power = sim.Power.values.sum(axis=0).mean(axis=0)
    free = np.maximum(wt.power(WS.astype(float)) * len(x), 1e-9)
    return np.round(np.clip(1 - power / free, 0, 1), 4).tolist()


def build_sizes():
    write('sizes.json', {
        'ws': WS.tolist(), 'densities': SIZE_DENSITIES, 'ti': TI,
        'farms': [{
            'mw': mw, 'turbine': name, 'points': np.round(spread(rows), 4).tolist(),
            'loss': {model: [size_loss(model, name, mw, d) for d in SIZE_DENSITIES] for model in pywake_calc.WAKE_MODELS},
        } for mw, farms in SIZE_FARMS.items() for name, rows in farms.items()],
    })


WIKI_WS = np.arange(0, 26.01, 0.5)
WIKI_TURBINES = ['V52', 'V80', 'IEA37', 'DTU10MW']


def custom_curves():
    """What a custom turbine with the numbers of a real one gets, for the Wiki's power curve figure."""
    out = {}
    for name in WIKI_TURBINES:
        spec = wind_turbines.get_preset_detail(name)['spec']
        wt, _spec, _curve = wind_turbines.build_parametric_turbine(
            name, spec['ratedKw'], spec['rotorDiameterM'], spec['hubHeightM'], spec['cutInMs'], spec['cutOutMs'])
        out[name] = {'powerKw': np.round(wt.power(WIKI_WS) / 1000, 1).tolist(), 'ct': np.round(wt.ct(WIKI_WS), 3).tolist()}
    return {'curves': out}


def build_wiki():
    write('../../components/wiki/figures/customCurves.json', custom_curves())


CURVE_WS = np.arange(0, 25.01, 0.25)


# Turbines of the Wind lab. The simulator's IEA 3.35 MW preset is left out: its
# curve was simplified for a layout benchmark and takes only 8% of the wind's
# power at 6 m/s, against 42 to 44% for the others, so it would teach that big
# rotors do badly in weak wind.
LAB_TURBINES = {'V80': 'Vestas V80', 'V52': 'Vestas V52', 'LOWWIND': 'Low-wind 3.35 MW', 'DTU10MW': 'DTU 10 MW'}


def turbine_entry(name):
    wt = wind_turbines.build_preset_turbine(name)
    return {
        'id': name,
        'name': LAB_TURBINES[name],
        'diameter': round(float(wt.diameter()), 1),
        'hubHeight': float(wt.hub_height()),
        'powerKw': np.round(wt.power(CURVE_WS) / 1000, 1).tolist(),
    }


def build_turbines():
    write('turbines.json', {'ws': CURVE_WS.tolist(), 'turbines': [turbine_entry(n) for n in LAB_TURBINES]})


def sector(direction, freq, a, k):
    return {'dirDeg': direction, 'freqPct': freq, 'weibullA': a, 'weibullK': k}


def example(freqs, a=9.0, k=2.0):
    total = sum(freqs)
    return [sector(i * 360 / len(freqs), round(100 * f / total, 3), a, k) for i, f in enumerate(freqs)]


# Two opposite seasonal winds, with the rest spread evenly.
MONSOON = [2, 2, 2, 2, 36, 16, 2, 2, 2, 2, 2, 10, 16, 2, 2, 2]

SITES = {
    'huaibong': ('Huai Bong, Korat', 15.2, 101.45),
    'hornsrev': ('Horns Rev, North Sea', 55.5, 7.9),
}




def at_map_level(rose, mean):
    """The same rose with the map's mean wind at 100 m. The weather model's 9 km
    grid smooths ridges out, for example, so it keeps only the directions, the steadiness,
    the growth with height and the timing."""
    model = rose.get('model', rose['at100']['mean'])
    factor = mean / rose['at100']['mean']
    return {**rose, 'model': model, 'meanWs': round(rose['meanWs'] * factor, 2), 'at100': {**rose['at100'], 'mean': mean},
            'sectors': [{**s, 'weibullA': round(s['weibullA'] * factor, 3)} for s in rose['sectors']]}


def map_level(roses):
    places = json.loads((OUT / 'sea.json').read_text())['places']
    return [at_map_level(r, places[r['id']]['ws']) if r['id'] in places else r for r in roses]


def build_roses():
    hub = float(wind_turbines.build_preset_turbine(TURBINE).hub_height())
    roses = [{'id': 'monsoon', 'name': 'Two monsoons', 'example': True, 'sectors': example(MONSOON)}]
    for key, (name, lat, lon) in SITES.items():
        r = wind_resource.get_wind_resource(lat, lon, hub)
        # The same three years at 100 m, where the weather model itself gives the speed.
        at100 = wind_resource.get_wind_resource(lat, lon, 100)
        roses.append({
            'id': key, 'name': name, 'lat': lat, 'lon': lon, 'years': r['dataYears'], 'height': hub,
            'meanWs': r['meanWindSpeed'],
            'at100': {'mean': at100['meanWindSpeed'], 'k': at100['weibullK'], 'shear': at100['shearExponent']},
            'sectors': [sector(s['dirDeg'], s['freqPct'], s['weibullA'], s['weibullK']) for s in r['sectors']],
        })
    roses.append({'id': 'even', 'name': 'Even from all sides', 'example': True, 'sectors': example([1] * 16)})
    write('roses.json', map_level(roses))


DAILY_YEARS = (2014, 2023)
DAILY_SITES = {
    **SITES,
    'kansas': ('Kansas, USA', 37.75, -99.0),
    'gujarat': ('Gujarat, India', 23.0, 70.0),
    'germany': ('Northern Germany', 52.5, 12.0),
    'patagonia': ('Patagonia, Argentina', -46.0, -68.0),
    'turkana': ('Lake Turkana, Kenya', 2.5, 36.75),
    'sahara': ('Sahara, Algeria', 23.0, 5.0),
}


def fetch_hours(lat, lon, start, end, model):
    """Hourly wind at 10 and 100 m. Names the model, because Open-Meteo's default
    changes from one model to another over the years."""
    for wait in (60, 120, None):
        r = requests.get(wind_resource.ARCHIVE_URL, timeout=120, params={
            'latitude': lat, 'longitude': lon, 'start_date': f'{start}-01-01', 'end_date': f'{end}-12-31',
            'hourly': 'wind_speed_10m,wind_speed_100m', 'models': model, 'wind_speed_unit': 'ms', 'timezone': 'GMT',
        })
        if r.status_code != 429 or wait is None:
            break
        time.sleep(wait)
    r.raise_for_status()
    hourly = r.json()['hourly']
    return pd.DataFrame({h: np.array(hourly[f'wind_speed_{h}m'], float) for h in (10, 100)}, index=pd.to_datetime(hourly['time']))


def daily_pattern(wind, lon, power):
    """Means by month and hour of local solar time, where the sun is highest
    around 12:00. Energy is % of the place's own average."""
    wind = wind.set_axis(wind.index + pd.Timedelta(hours=round(lon / 15))).dropna()
    # Each hour goes through the power curve before averaging.
    output = pd.Series(np.interp(wind[100], CURVE_WS, power, right=0), wind.index)
    energy = output.groupby([wind.index.month, wind.index.hour]).mean().unstack().to_numpy()
    speeds = wind.groupby(wind.index.hour).mean()
    return {
        'energy': np.round(energy / output.mean() * 100).astype(int).tolist(),
        'ws10': speeds[10].round(2).tolist(), 'ws100': speeds[100].round(2).tolist(),
    }


def build_daily():
    power = np.array(turbine_entry(TURBINE)['powerKw'])
    first, last = DAILY_YEARS
    places = []
    for key, (name, lat, lon) in DAILY_SITES.items():
        parts = []
        for start in range(first, last + 1, 5):
            parts.append(fetch_hours(lat, lon, start, min(start + 4, last), 'era5'))
            time.sleep(15)
        places.append({'id': key, 'name': name, 'lat': lat, 'lon': lon, **daily_pattern(pd.concat(parts), lon, power)})
        print(name, flush=True)
    write('daily.json', {'years': DAILY_YEARS, 'powerKw': power.tolist(), 'places': places})


# Whole years without a 29 February, the same as the Wind lab's numbers.
HOUR_YEARS = (2021, 2023)
HOUR_STEP = 0.15


def build_hours():
    """Every hour at the Wind lab's places, 100 m, one byte each."""
    places = []
    for key, (name, lat, lon) in SITES.items():
        # The model behind wind_resource.py, so the charts agree with the sliders.
        wind = fetch_hours(lat, lon, *HOUR_YEARS, 'ecmwf_ifs')[100].to_numpy()
        assert not np.isnan(wind).any() and wind.max() < 255 * HOUR_STEP
        # Solar time. The few hours pushed over the end go to the start.
        steps = np.round(np.roll(wind, round(lon / 15)) / HOUR_STEP).astype(np.uint8)
        places.append({'id': key, 'name': name, 'k': round(wind_resource._weibull_fit(wind)[1], 3),
                       'speeds': base64.b64encode(steps.tobytes()).decode('ascii')})
    write('hours.json', {'years': list(range(HOUR_YEARS[0], HOUR_YEARS[1] + 1)), 'step': HOUR_STEP, 'places': places})


def build_world():
    import world  # needs numcodecs, which the API doesn't install
    # The probe lets a test notice that the turbines have changed since.
    write('world.json', {**world.build(map_curves(world.TURBINES)), 'probe': world_probe()})


def map_curves(names):
    return {name: (CURVE_WS, np.array(turbine_entry(name)['powerKw'])) for name in names}


def build_thailand():
    import thailand
    data, files = thailand.build(map_curves(thailand.TURBINES))
    write('thailand.json', {**data, 'probe': world_probe()})
    (OUT / 'zoom').mkdir(exist_ok=True)
    write('thailand-map.json', thailand.outline())
    for key, content in files.items():
        (OUT / 'zoom' / f'{key}.bin').write_bytes(content)
        print(f'zoom/{key}.bin: {len(content) / 1024:.0f} KB')


def generic_curve(rotor, hub, kw):
    """Like the low-wind preset: PyWake's calculator for a given size."""
    wt = GenericWindTurbine('generic', rotor, hub, kw, turbulence_intensity=TI, ws_cutin=3, ws_cutout=25)
    return CURVE_WS, np.round(wt.power(CURVE_WS) / 1000, 1)


def build_farms():
    import thailand
    write('farms.json', thailand.farms(generic_curve))


def build_sea():
    import sea
    turbines = json.loads((OUT / 'farms.json').read_text())['turbines']
    write('sea.json', {**sea.build(map_curves(sea.TURBINES), turbines), 'probe': world_probe()})


def world_probe():
    """Capacity factor of each map turbine in one fixed wind, %."""
    import world
    wind = np.array([8.0]), np.array([2.0])
    return {n: round(100 * float(world.capacity(world.capacity_table(CURVE_WS, np.array(turbine_entry(n)['powerKw'])), *wind)[0]), 3)
            for n in world.TURBINES}


if __name__ == '__main__':
    builders = {'layouts': build_layouts, 'sizes': build_sizes, 'wiki': build_wiki, 'turbines': build_turbines, 'roses': build_roses, 'daily': build_daily, 'hours': build_hours, 'world': build_world,
                'thailand': build_thailand, 'farms': build_farms, 'sea': build_sea}
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('what', choices=list(builders))
    builders[parser.parse_args().what]()
