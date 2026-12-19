"""World map of the Wind Atlas: wind energy on land, by 1-degree cell.

Reads about 3 GB over the internet and keeps none of it on disk. Sources:
Global Wind Atlas 4 (DTU, CC BY 4.0, doi.org/10.11583/DTU.28955267) through
Figshare's download API, NASA POWER for the months, Natural Earth for the land.
"""
import datetime
import math
import time
from concurrent.futures import ThreadPoolExecutor

import numcodecs
import numpy as np
import requests
from PIL import Image, ImageDraw

from cog import TILE, Cog

FIGSHARE = 'https://api.figshare.com/v2/file/download'
# Name: file, level of detail. 1 is about 500 m, 2 is 1 km, 3 is 2 km. Ridges
# need the finest wind; the others change slowly from place to place.
LAYERS = {'a': (55360937, 1), 'k': (55367729, 2), 'density': (54304652, 3), 'rugged': (54302798, 3)}
POWER = 'https://nasa-power.s3.us-west-2.amazonaws.com/merra2/temporal/power_merra2_climatology_temporal_lst.zarr'
NATURAL_EARTH = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson'

WEST, SOUTH, NORTH = -180, -56, 80
# Map points per cell side: for the wind, and for the land mask.
FINE, MASK = 200, 50
# A cell belongs to the map when this much of it is land.
MIN_LAND = 0.25
# Ice sheets can't be built on, and their wind would top every list.
MAX_ICE = 0.5
# "Windiest land" is this share of a cell's land.
TOP = 0.10
TURBINES = ('V80', 'LOWWIND')
STANDARD_DENSITY = 1.225
# Share of steep slopes nearby above which GWA calls for caution.
RUGGED = 0.05


def capacity_table(ws, power):
    """Capacity factor by Weibull A (steps of 0.05 m/s) and k (steps of 0.02),
    summed like lib/atlas/wind.ts."""
    half = (ws[1] - ws[0]) / 2
    a = np.maximum(np.arange(0, 40.01, 0.05), 1e-3)[:, None]
    k = np.arange(0.5, 8.01, 0.02)[None, :]

    def below(u):
        return 1 - np.exp(-(max(u, 0) / a) ** k)
    return sum(p * (below(u + half) - below(u - half)) for u, p in zip(ws, power / power.max()))


def capacity(table, a, k):
    """Capacity factor, read between the steps of the table."""
    i = np.clip(a / 0.05, 0, table.shape[0] - 1.001)
    j = np.clip((k - 0.5) / 0.02, 0, table.shape[1] - 1.001)
    i0, j0 = i.astype(int), j.astype(int)
    di, dj = i - i0, j - j0
    return ((1 - di) * (1 - dj) * table[i0, j0] + di * (1 - dj) * table[i0 + 1, j0]
            + (1 - di) * dj * table[i0, j0 + 1] + di * dj * table[i0 + 1, j0 + 1])


def equivalent_scale(a, density):
    """Thin air carries less energy, so it acts like slower wind (the rule of
    IEC 61400-12-1 for turbines that pitch their blades)."""
    return a * np.cbrt(density / STANDARD_DENSITY)


GAMMA = np.array([math.gamma(1 + 1 / k) for k in np.arange(0.5, 8.01, 0.02)])


def mean_speed(a, k):
    return a * np.interp(k, np.arange(0.5, 8.01, 0.02), GAMMA)


class Window:
    """Reads 1-degree squares of a layer, row by row."""

    def __init__(self, file, level):
        self.cog, self.level, self.tiles = Cog(f'{FIGSHARE}/{file}'), level, {}
        self.size = round(1 / self.cog.step(level))

    def corner(self, lat, lon):
        """Top left pixel of the square whose south-west corner is given."""
        step = self.cog.step(self.level)
        return round((self.cog.north - lat - 1) / step), round((lon - self.cog.west) / step)

    def parts(self, lat, lon):
        rows, cols = self.cog.shape(self.level)
        r, c = self.corner(lat, lon)
        return [(i, j) for i in range(max(r, 0) // TILE, min(r + self.size - 1, rows - 1) // TILE + 1)
                for j in range(c // TILE, min(c + self.size - 1, cols - 1) // TILE + 1)]

    def prepare(self, lat, lons, pool):
        needed = {p for lon in lons for p in self.parts(lat, lon)}
        self.tiles = {p: t for p, t in self.tiles.items() if p in needed}
        self.tiles.update(self.cog.tiles(self.level, needed - self.tiles.keys(), pool))

    def square(self, lat, lon, size):
        out = np.full((self.size, self.size), np.nan, np.float32)
        r, c = self.corner(lat, lon)
        for i, j in self.parts(lat, lon):
            top, left = max(r, i * TILE), max(c, j * TILE)
            bottom, right = min(r + self.size, (i + 1) * TILE), min(c + self.size, (j + 1) * TILE)
            out[top - r:bottom - r, left - c:right - c] = self.tiles[i, j][top - i * TILE:bottom - i * TILE, left - j * TILE:right - j * TILE]
        return np.kron(out, np.ones((size // self.size,) * 2, np.float32)) if size > self.size else out


def shapes(name):
    r = requests.get(f'{NATURAL_EARTH}/{name}.geojson', timeout=300)
    r.raise_for_status()
    return r.json()['features']


def rings(geometry):
    """(points in degrees, is a hole) of a GeoJSON polygon."""
    for polygon in [geometry['coordinates']] if geometry['type'] == 'Polygon' else geometry['coordinates']:
        for i, ring in enumerate(polygon):
            yield [(x, y) for x, y, *_ in ring], i > 0


def paint(draw, geometry, value):
    for ring, hole in rings(geometry):
        draw.polygon([((x - WEST) * MASK, (NORTH - y) * MASK) for x, y in ring], fill=0 if hole else value)


def blank():
    return Image.new('L', (360 * MASK, (NORTH - SOUTH) * MASK), 0)


def ice_mask():
    """True on glaciers and ice sheets."""
    image = blank()
    for area in shapes('ne_10m_glaciated_areas'):
        paint(ImageDraw.Draw(image), area['geometry'], 1)
    return np.array(image, bool)


def mostly_ice(ice, land, lat, lon):
    """Whether a cell is too icy for the map."""
    where = slice((NORTH - 1 - lat) * MASK, (NORTH - lat) * MASK), slice((lon - WEST) * MASK, (lon - WEST + 1) * MASK)
    return ice[where][land[where] > 0].mean() > MAX_ICE


def land_mask():
    """(countries, mask): mask holds 1 + country number, or 0 for water. The
    first row is the northernmost."""
    countries = [f for f in shapes('ne_50m_admin_0_countries') if f['properties']['NAME'] != 'Antarctica']
    assert len(countries) < 255
    image = blank()
    draw = ImageDraw.Draw(image)

    def extent(i):
        outer = np.concatenate([ring for ring, hole in rings(countries[i]['geometry']) if not hole])
        return np.prod(np.ptp(outer, axis=0))

    # Large first, so countries inside others are drawn over the hole.
    for i in sorted(range(len(countries)), key=extent, reverse=True):
        paint(draw, countries[i]['geometry'], i + 1)
    for lake in shapes('ne_10m_lakes'):
        if lake['geometry']:
            paint(draw, lake['geometry'], 0)
    return countries, np.array(image)


def month_ratios():
    """Monthly wind against the yearly mean at 50 m: [month][lat][lon], with
    latitude from the south in steps of 0.5 and longitude of 0.625."""
    meta = requests.get(f'{POWER}/.zmetadata', timeout=60).json()['metadata']

    def load(name):
        m = meta[f'{name}/.zarray']
        codec, filters = numcodecs.get_codec(m['compressor']), [numcodecs.get_codec(f) for f in m['filters'] or []]
        out = np.empty(m['shape'], m['dtype'])
        blocks = list(np.ndindex(*[-(-s // c) for s, c in zip(m['shape'], m['chunks'])]))

        def read(block):
            r = requests.get(f"{POWER}/{name}/{m.get('dimension_separator', '.').join(map(str, block))}", timeout=60)
            r.raise_for_status()
            data = np.frombuffer(codec.decode(r.content), m['dtype'])
            for f in reversed(filters):
                data = f.decode(data)
            data = np.asarray(data).reshape(m['chunks'])
            where = tuple(slice(b * c, min((b + 1) * c, s)) for b, c, s in zip(block, m['chunks'], m['shape']))
            out[where] = data[tuple(slice(0, w.stop - w.start) for w in where)]
        with ThreadPoolExecutor(8) as pool:
            list(pool.map(read, blocks))
        return out

    speed, lat, lon = load('WS50M'), load('lat'), load('lon')
    assert speed.shape[0] == 13 and abs(lat[0] + 90) < 1e-6 and abs(lon[0] + 180) < 1e-6, (lat[:2], lon[:2])
    # The last entry is the year.
    assert np.nanmax(np.abs(speed[:12].mean(axis=0) / speed[12] - 1)) < 0.05
    return speed[:12] / speed[:12].mean(axis=0)


def cell_months(ratios, lat, lon):
    """The four nearest grid points, weighted by distance from the cell centre."""
    y, x = (lat + 0.5 + 90) / 0.5, ((lon + 0.5 + 180) / 0.625) % 576
    i, j = int(y), int(x)
    dy, dx = y - i, x - j
    j1 = (j + 1) % 576
    return ((1 - dy) * ((1 - dx) * ratios[:, i, j] + dx * ratios[:, i, j1])
            + dy * ((1 - dx) * ratios[:, i + 1, j] + dx * ratios[:, i + 1, j1]))


def measure(a, k, density, land, tables):
    """Average and windiest land of one cell, or None without data."""
    ok = land & (a > 0) & (k > 0) & (density > 0)
    if ok.sum() < 0.5 * land.sum():
        return None
    a, k = a[ok], k[ok]
    scale = equivalent_scale(a, density[ok])
    speed = mean_speed(a, k)
    n = max(1, round(len(a) * TOP))
    windiest = np.argpartition(speed, len(a) - n)[-n:]
    out = {'ws': speed.mean(), 'wsTop': speed[windiest].mean(), 'scale': scale.mean(), 'k': k.mean()}
    for name, table in tables.items():
        cf = capacity(table, scale, k)
        out[name], out[name + 'Top'] = cf.mean() * 100, cf[windiest].mean() * 100
    return out


def build(curves):
    """`curves`: {turbine: (speeds, power)}. Returns the contents of world.json."""
    tables = {name: capacity_table(*curve) for name, curve in curves.items()}
    countries, mask = land_mask()
    ice = ice_mask()
    ratios = month_ratios()
    layers = {name: Window(*spec) for name, spec in LAYERS.items()}
    print('land mask and months ready', flush=True)
    found, skipped, start = [], 0, time.time()
    with ThreadPoolExecutor(4) as pool:
        for lat in range(NORTH - 1, SOUTH - 1, -1):
            strip = mask[(NORTH - 1 - lat) * MASK:(NORTH - lat) * MASK].reshape(MASK, 360, MASK)
            lons = [WEST + c for c in np.flatnonzero((strip > 0).mean(axis=(0, 2)) >= MIN_LAND)]
            lons = [lon for lon in lons if not mostly_ice(ice, mask, lat, lon)]
            for layer in layers.values():
                layer.prepare(lat, lons, pool)
            for lon in lons:
                part = strip[:, lon - WEST]
                owner = int(np.bincount(part[part > 0]).argmax()) - 1
                land = np.kron(part > 0, np.ones((FINE // MASK,) * 2, bool))
                a, k, density = (layers[n].square(lat, lon, FINE) for n in ('a', 'k', 'density'))
                cell = measure(a, k, density, land, tables)
                if cell is None:
                    skipped += 1
                    continue
                rugged = layers['rugged'].square(lat, lon, MASK)[part > 0]
                months = capacity(tables['V80'], cell['scale'] * cell_months(ratios, lat, lon), np.full(12, cell['k']))
                found.append({'owner': owner, 'row': lat - SOUTH, 'col': lon - WEST, **cell,
                              'rugged': float(np.mean(rugged > RUGGED)), 'months': months / months.mean() * 100})
            if lat % 10 == 0:
                read = sum(w.cog.remote.bytes for w in layers.values()) / 1e9
                print(f'{lat:4d} degrees: {len(found)} cells, {read:.2f} GB read, {time.time() - start:.0f} s', flush=True)
    print(f'{len(found)} cells, {skipped} without data')

    def column(key, digits=0):
        return [round(float(c[key]), digits) if digits else int(round(c[key])) for c in found]
    used = sorted({c['owner'] for c in found})
    return {
        'built': datetime.date.today().isoformat(), 'west': WEST, 'south': SOUTH, 'step': 1,
        'countries': [{'iso': countries[i]['properties']['ADM0_A3'], 'name': countries[i]['properties']['NAME_LONG']} for i in used],
        'cells': {
            'owner': [used.index(c['owner']) for c in found], 'row': column('row'), 'col': column('col'),
            'ws': column('ws', 1), 'wsTop': column('wsTop', 1),
            'cf': {t: {'typical': column(t, 1), 'top': column(t + 'Top', 1)} for t in tables},
            'rugged': [int(c['rugged'] > 0.5) for c in found],
            'months': [[int(round(c['months'][m])) for c in found] for m in range(12)],
        },
    }

