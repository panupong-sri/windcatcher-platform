"""Wind and water depth in the seas around Thailand, and three places compared.

Wind is the Global Wind Atlas, read as in world.py (about 50 MB, nothing kept
on disk); land is masked out here instead of the sea. Depth is NOAA's ETOPO
2022 at 60 arc-seconds, read through ERDDAP for this area only.
"""
import base64
import datetime
import time
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import requests
from PIL import Image, ImageDraw

from world import TURBINES, Window, capacity, capacity_table, equivalent_scale, mean_speed, rings, shapes

WEST, EAST, SOUTH, NORTH = 95, 104, 5, 14
# Cells per degree (about 5.5 km), and points per degree of the wind and the land mask.
CELLS, FINE, MASK = 20, 100, 100
LAYERS = {'a': (55360937, 2), 'k': (55367729, 2), 'density': (54304652, 3)}
DETAIL = {'a': (55360937, 0), 'k': (55367729, 1), 'density': (54304652, 3)}
# A cell counts as sea when this much of it is.
MIN_SEA = 0.9
# The sea belongs to the nearest coast, up to this far out, km.
REACH = 200
# Fixed foundations stand in water up to about this deep, m (World Bank's limit).
FIXED = 50
# Farms closer to the beach than this are left out of the search for the best place, km.
NEAR = 10
# Steps of the packed wind and capacity factors.
SPEED_STEP, CF_STEP = 0.05, 0.3
ETOPO = 'https://oceanwatch.pifsc.noaa.gov/erddap/griddap/ETOPO_2022_v1_60s.csvp'
HORNS_REV = (55.5, 7.9)
# The real farm there has V80s on 70 m towers. Lifetime capacity factor to the
# end of 2018, 16.2 years: Danish Energy Agency data, worked out by
# energynumbers.info/capacity-factors-at-danish-offshore-wind-farms.
REAL = {'hub': 70, 'cf': 41.2, 'years': [2002, 2018]}
A_50M = (55364069, 0)


def depths(south, west, north, east):
    """Metres above the sea by arc-minute, first row southernmost."""
    half = 1 / 120
    box = f'[({south + half}):1:({north - half})][({west + half}):1:({east - half})]'
    for wait in (0, 5, 20, 60):
        time.sleep(wait)
        r = requests.get(f'{ETOPO}?z{box}', timeout=300)
        if r.ok:
            break
    r.raise_for_status()
    z = np.array([line.rsplit(',', 1)[1] for line in r.text.splitlines()[1:]], np.float32)
    return z.reshape(round((north - south) * 60), round((east - west) * 60))


def land_mask():
    """2 on Thai land, 1 on other land, 0 at sea. First row northernmost."""
    image = Image.new('L', ((EAST - WEST) * MASK, (NORTH - SOUTH) * MASK), 0)
    draw = ImageDraw.Draw(image)
    for f in shapes('ne_10m_admin_0_countries'):
        value = 2 if f['properties']['ADM0_A3'] == 'THA' else 1
        for ring, hole in rings(f['geometry']):
            xs, ys = zip(*ring)
            if max(xs) > WEST and min(xs) < EAST and max(ys) > SOUTH and min(ys) < NORTH:
                draw.polygon([((x - WEST) * MASK, (NORTH - y) * MASK) for x, y in ring], fill=0 if hole else value)
    return np.array(image)


def coast_distance(mask, value, lat, lon):
    """km from each position to the nearest land with this value."""
    land = mask == value
    inner = np.zeros_like(land)
    inner[1:-1, 1:-1] = land[1:-1, 1:-1] & land[:-2, 1:-1] & land[2:, 1:-1] & land[1:-1, :-2] & land[1:-1, 2:]
    r, c = np.nonzero(land & ~inner)
    la, lo = NORTH - (r + 0.5) / MASK, WEST + (c + 0.5) / MASK
    return np.array([np.sqrt(((la - y) * 110.57) ** 2 + ((lo - x) * 111.32 * np.cos(np.radians(y))) ** 2).min() for y, x in zip(lat, lon)])


def wind(specs, squares, size, pool):
    """{(lat, lon): {layer: values}} for 1-degree squares."""
    windows = {n: Window(*s) for n, s in specs.items()}
    out = {s: {} for s in squares}
    for lat in sorted({s[0] for s in squares}, reverse=True):
        lons = sorted(lon for la, lon in squares if la == lat)
        for name, w in windows.items():
            w.prepare(lat, lons, pool)
            for lon in lons:
                out[lat, lon][name] = w.square(lat, lon, size)
    print(f'{sum(w.cog.remote.bytes for w in windows.values()) / 1e6:.0f} MB read', flush=True)
    return out


def place(points, tables, pool):
    """Average wind and capacity factors at positions, from the full detail."""
    squares = {(int(la // 1), int(lo // 1)) for la, lo in points}
    data = wind(DETAIL, squares, 400, pool)
    rows = []
    for la, lo in points:
        s = data[int(la // 1), int(lo // 1)]
        at = int((la // 1 + 1 - la) * 400), int((lo % 1) * 400)
        a, k, d = (float(s[n][at]) for n in ('a', 'k', 'density'))
        scale = np.array([equivalent_scale(a, d)])
        rows.append([mean_speed(a, k), *(100 * capacity(t, scale, np.array([k]))[0] for t in tables.values())])
    mean = np.mean(rows, axis=0)
    return {'ws': round(float(mean[0]), 2), 'cf': {t: round(float(v), 1) for t, v in zip(tables, mean[1:])}}


def real_farm(table, pool):
    """The V80 at Horns Rev on the real farm's towers, before losses, beside its real output."""
    la, lo = HORNS_REV
    square = (int(la // 1), int(lo // 1))
    s = wind({**DETAIL, 'a50': A_50M}, {square}, 400, pool)[square]
    at = int((la // 1 + 1 - la) * 400), int((lo % 1) * 400)
    a, a50, k, d = (float(s[n][at]) for n in ('a', 'a50', 'k', 'density'))
    hub = a50 * (a / a50) ** (np.log(REAL['hub'] / 50) / np.log(2))
    cf = 100 * capacity(table, np.array([equivalent_scale(hub, d)]), np.array([k]))[0]
    return {**REAL, 'model': round(float(cf), 1)}


def packed(values):
    return base64.b64encode(np.asarray(values).astype(np.uint8).tobytes()).decode('ascii')


def build(curves, turbines):
    """`turbines`: positions of real ones, for the ridge at Huai Bong."""
    tables = {n: capacity_table(*c) for n, c in curves.items()}
    mask = land_mask()
    z = depths(SOUTH, WEST, NORTH, EAST)[::-1]
    n, m, f, d = (NORTH - SOUTH) * CELLS, MASK // CELLS, FINE // CELLS, 60 // CELLS
    share = (mask == 0).reshape(n, m, -1, m).mean(axis=(1, 3))
    rows, cols = np.nonzero(share >= MIN_SEA)
    lat, lon = NORTH - (rows + 0.5) / CELLS, WEST + (cols + 0.5) / CELLS
    thai, other = coast_distance(mask, 2, lat, lon), coast_distance(mask, 1, lat, lon)
    near = (thai <= REACH) & (thai <= other)
    cells, lost = [], 0
    with ThreadPoolExecutor(4) as pool:
        squares = {(int(la // 1), int(lo // 1)) for la, lo in zip(lat[near], lon[near])}
        data = wind(LAYERS, squares, FINE, pool)
        for r, c, la, lo, km in zip(rows[near], cols[near], lat[near], lon[near], thai[near]):
            square = data[int(la // 1), int(lo // 1)]
            i, j = r % CELLS * f, c % CELLS * f
            a, k, density = (square[name][i:i + f, j:j + f] for name in ('a', 'k', 'density'))
            ok = (a > 0) & (k > 0) & (density > 0)
            deep = z[r * d:(r + 1) * d, c * d:(c + 1) * d]
            deep = deep[deep < 0]
            if ok.mean() < 0.5 or not deep.size:
                lost += 1
                continue
            a, k = a[ok], k[ok]
            scale = equivalent_scale(a, density[ok])
            cells.append({'row': n - 1 - int(r), 'col': int(c), 'ws': float(mean_speed(a, k).mean()), 'depth': float(-deep.mean()), 'km': float(km),
                          **{t: 100 * float(capacity(table, scale, k).mean()) for t, table in tables.items()}})
        print(f'{len(cells)} cells, {lost} without data')
        here = [(la, lo) for la, lo in turbines if abs(la - 15.25) < 0.22 and abs(lo - 101.47) < 0.22]
        ridge, horns = place(here, tables, pool), place([HORNS_REV], tables, pool)
        horns['real'] = real_farm(tables['V80'], pool)
    la, lo = HORNS_REV
    around = depths(la - 0.05, lo - 0.05, la + 0.05, lo + 0.05)
    horns['depth'] = round(float(-around.mean()))

    def column(key, step=1):
        values = np.round([c[key] / step for c in cells])
        assert values.min() >= 0 and values.max() <= 255, key
        return packed(values)
    depth = np.round([c['depth'] for c in cells])
    return {
        'built': datetime.date.today().isoformat(), 'west': WEST, 'south': SOUTH, 'step': 1 / CELLS, 'reach': REACH, 'fixed': FIXED, 'near': NEAR,
        'steps': {'ws': SPEED_STEP, 'cf': CF_STEP},
        'cells': {'row': column('row'), 'col': column('col'), 'ws': column('ws', SPEED_STEP), 'km': column('km'),
                  'deep': packed(depth // 256), 'depth': packed(depth % 256), 'cf': {t: column(t, CF_STEP) for t in tables}},
        'places': {'huaibong': ridge, 'hornsrev': horns},
    }
