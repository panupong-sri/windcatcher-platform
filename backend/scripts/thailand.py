"""Thailand in detail for the Wind Atlas: 5 km cells, provinces, four regions
at 250 m, and a comparison with real wind farms.

Same sources as world.py, read the same way (about 0.2 GB, nothing kept on
disk), plus turbine positions from OpenStreetMap and the official province
borders: Royal Thai Survey Department, published by OCHA (CC BY-IGO). Simpler
borders cut across ridges and give windy land to the wrong province.
"""
import collections
import datetime
import gzip
import io
import json
import subprocess
import time
import zipfile
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import requests
from PIL import Image, ImageDraw

import world
from check_size import RemoteFile
from world import TURBINES, Window, capacity, capacity_table, cell_months, equivalent_scale, mean_speed, rings, shapes

WEST, EAST, SOUTH, NORTH = 97, 106, 5, 21
# Map points per degree (about 275 m) and per side of a 0.05-degree cell.
FINE, CELL = 400, 20
# Months come from a 0.5-degree grid, so they are kept per block of cells.
BLOCK = 5
# File and level of detail, as in world.py, with the wind at full detail.
LAYERS = {'a': (55360937, 0), 'k': (55367729, 1), 'density': (54304652, 3), 'rugged': (54302798, 2), 'height': (54319058, 0)}
A_150M = (55362353, 0)
# Limits for "windy land", m/s.
WINDY = (6, 7)

# South-west corner of each 1.5-degree region, and where its first slice runs.
SPAN = 1.5
REGIONS = {
    'khorat': ('Khorat edge', 14.5, 101.0, 15.18),
    'mukdahan': ('Mukdahan–Ubon', 15.3, 104.2, 16.37),
    'tak': ('Tak mountains', 16.5, 98.3, 17.2),
    'prachuap': ('Prachuap hills', 11.3, 98.9, 11.8),
}
# Steps of the zoom files: one byte each, except height with two.
SPEED_STEP, CF_STEP = 0.05, 0.3

THAI = {
    'Amnat Charoen': 'อำนาจเจริญ', 'Ang Thong': 'อ่างทอง', 'Bangkok': 'กรุงเทพมหานคร', 'Bueng Kan': 'บึงกาฬ',
    'Buri Ram': 'บุรีรัมย์', 'Chachoengsao': 'ฉะเชิงเทรา', 'Chai Nat': 'ชัยนาท', 'Chaiyaphum': 'ชัยภูมิ',
    'Chanthaburi': 'จันทบุรี', 'Chiang Mai': 'เชียงใหม่', 'Chiang Rai': 'เชียงราย', 'Chon Buri': 'ชลบุรี',
    'Chumphon': 'ชุมพร', 'Kalasin': 'กาฬสินธุ์', 'Kamphaeng Phet': 'กำแพงเพชร', 'Kanchanaburi': 'กาญจนบุรี',
    'Khon Kaen': 'ขอนแก่น', 'Krabi': 'กระบี่', 'Lampang': 'ลำปาง', 'Lamphun': 'ลำพูน', 'Loei': 'เลย',
    'Lop Buri': 'ลพบุรี', 'Mae Hong Son': 'แม่ฮ่องสอน', 'Maha Sarakham': 'มหาสารคาม', 'Mukdahan': 'มุกดาหาร',
    'Nakhon Nayok': 'นครนายก', 'Nakhon Pathom': 'นครปฐม', 'Nakhon Phanom': 'นครพนม', 'Nakhon Ratchasima': 'นครราชสีมา',
    'Nakhon Sawan': 'นครสวรรค์', 'Nakhon Si Thammarat': 'นครศรีธรรมราช', 'Nan': 'น่าน', 'Narathiwat': 'นราธิวาส',
    'Nong Bua Lam Phu': 'หนองบัวลำภู', 'Nong Khai': 'หนองคาย', 'Nonthaburi': 'นนทบุรี', 'Pathum Thani': 'ปทุมธานี',
    'Pattani': 'ปัตตานี', 'Phangnga': 'พังงา', 'Phatthalung': 'พัทลุง', 'Phayao': 'พะเยา', 'Phetchabun': 'เพชรบูรณ์',
    'Phetchaburi': 'เพชรบุรี', 'Phichit': 'พิจิตร', 'Phitsanulok': 'พิษณุโลก', 'Phra Nakhon Si Ayutthaya': 'พระนครศรีอยุธยา',
    'Phrae': 'แพร่', 'Phuket': 'ภูเก็ต', 'Prachin Buri': 'ปราจีนบุรี', 'Prachuap Khiri Khan': 'ประจวบคีรีขันธ์',
    'Ranong': 'ระนอง', 'Ratchaburi': 'ราชบุรี', 'Rayong': 'ระยอง', 'Roi Et': 'ร้อยเอ็ด', 'Sa Kaeo': 'สระแก้ว',
    'Sakon Nakhon': 'สกลนคร', 'Samut Prakan': 'สมุทรปราการ', 'Samut Sakhon': 'สมุทรสาคร', 'Samut Songkhram': 'สมุทรสงคราม',
    'Saraburi': 'สระบุรี', 'Satun': 'สตูล', 'Si Sa Ket': 'ศรีสะเกษ', 'Sing Buri': 'สิงห์บุรี', 'Songkhla': 'สงขลา',
    'Sukhothai': 'สุโขทัย', 'Suphan Buri': 'สุพรรณบุรี', 'Surat Thani': 'สุราษฎร์ธานี', 'Surin': 'สุรินทร์', 'Tak': 'ตาก',
    'Trang': 'ตรัง', 'Trat': 'ตราด', 'Ubon Ratchathani': 'อุบลราชธานี', 'Udon Thani': 'อุดรธานี', 'Uthai Thani': 'อุทัยธานี',
    'Uttaradit': 'อุตรดิตถ์', 'Yala': 'ยะลา', 'Yasothon': 'ยโสธร',
}

REGION = {name: region for region, names in {
    'Northeastern':
        'Amnat Charoen, Bueng Kan, Buri Ram, Chaiyaphum, Kalasin, Khon Kaen, Loei, Maha Sarakham, Mukdahan, Nakhon '
        'Phanom, Nakhon Ratchasima, Nong Bua Lam Phu, Nong Khai, Roi Et, Sakon Nakhon, Si Sa Ket, Surin, Ubon '
        'Ratchathani, Udon Thani, Yasothon',
    'Central':
        'Ang Thong, Bangkok, Chai Nat, Kamphaeng Phet, Lop Buri, Nakhon Pathom, Nakhon Sawan, Nonthaburi, Pathum Thani, '
        'Phetchabun, Phichit, Phitsanulok, Phra Nakhon Si Ayutthaya, Samut Prakan, Samut Sakhon, Samut Songkhram, '
        'Saraburi, Sing Buri, Sukhothai, Suphan Buri, Uthai Thani',
    'Eastern':
        'Chachoengsao, Chanthaburi, Chon Buri, Nakhon Nayok, Prachin Buri, Rayong, Sa Kaeo, Trat',
    'Northern':
        'Chiang Mai, Chiang Rai, Lampang, Lamphun, Mae Hong Son, Nan, Phayao, Phrae, Uttaradit',
    'Southern':
        'Chumphon, Krabi, Nakhon Si Thammarat, Narathiwat, Pattani, Phangnga, Phatthalung, Phuket, Ranong, Satun, '
        'Songkhla, Surat Thani, Trang, Yala',
    'Western':
        'Kanchanaburi, Phetchaburi, Prachuap Khiri Khan, Ratchaburi, Tak',
}.items() for name in names.split(', ')}

BORDERS = ('https://data.humdata.org/dataset/d24bdc45-eb4c-4e3d-8b16-44db02667c27/resource/'
           'e31869f3-bc0a-4635-b70a-6f93ef12cbce/download/tha_admin_boundaries.geojson.zip')


def provinces():
    """Official borders by name: reads one file of the archive, about 24 MB."""
    r = requests.get(BORDERS, headers={'Range': 'bytes=0-0'}, timeout=60)
    r.raise_for_status()
    archive = RemoteFile(r.url, int(r.headers['Content-Range'].split('/')[1]))
    with zipfile.ZipFile(io.BufferedReader(archive, 1 << 23)) as z:
        found = json.load(z.open('tha_admin1.geojson'))['features']
    for f in found:
        p = f['properties']
        f['properties'] = {'name': p['adm1_name'], 'thai': p['adm1_name1'], 'km2': p['area_sqkm']}
    found.sort(key=lambda f: f['properties']['name'])
    assert {f['properties']['name']: f['properties']['thai'] for f in found} == THAI
    return found


def outline():
    """Simplified borders for drawing: the text of thailand-map.json. Needs npx."""
    shapes = {'type': 'FeatureCollection', 'features': [{'type': 'Feature', 'properties': {}, 'geometry': f['geometry']} for f in provinces()]}
    run = subprocess.run(
        ['npx', '--yes', 'mapshaper@0.8.24', '-i', '-', 'name=provinces', '-clean', '-simplify', 'interval=350', 'keep-shapes',
         '-filter-islands', 'min-area=1km2', '-o', '-', 'format=topojson', 'quantization=20000'],
        input=json.dumps(shapes), capture_output=True, text=True, check=True)
    return json.loads(run.stdout)


def province_mask(found):
    """1 + province number for every map point, 0 elsewhere and on lakes."""
    # Drawn three times finer and read at the middle of each point: drawing
    # covers every square an edge touches, which would widen small provinces.
    fine = 3 * FINE
    image = Image.new('L', ((EAST - WEST) * fine, (NORTH - SOUTH) * fine), 0)
    draw = ImageDraw.Draw(image)

    def paint(geometry, value):
        for ring, hole in rings(geometry):
            draw.polygon([((x - WEST) * fine, (NORTH - y) * fine) for x, y in ring], fill=0 if hole else value)
    for i, f in enumerate(found):
        paint(f['geometry'], i + 1)
    for lake in shapes('ne_10m_lakes'):
        if lake['geometry']:
            paint(lake['geometry'], 0)
    return np.array(image)[1::3, 1::3].copy()


def regions_mask():
    """Squares that the zoom regions touch, so their hills reach the edge."""
    return {(lat, lon) for _, s, w, _ in REGIONS.values()
            for lat in range(int(s), int(np.ceil(s + SPAN))) for lon in range(int(w), int(np.ceil(w + SPAN)))}


def read(mask):
    """Every layer on the fine grid, NaN where nothing was needed."""
    layers = {n: Window(*spec) for n, spec in LAYERS.items()}
    out = {n: np.full(mask.shape, np.nan, np.float32) for n in layers}
    zoomed, start = regions_mask(), time.time()
    with ThreadPoolExecutor(4) as pool:
        for lat in range(NORTH - 1, SOUTH - 1, -1):
            rows = slice((NORTH - 1 - lat) * FINE, (NORTH - lat) * FINE)
            lons = [lon for lon in range(WEST, EAST)
                    if (lat, lon) in zoomed or mask[rows, (lon - WEST) * FINE:(lon - WEST + 1) * FINE].any()]
            for name, layer in layers.items():
                layer.prepare(lat, lons, pool)
                for lon in lons:
                    out[name][rows, (lon - WEST) * FINE:(lon - WEST + 1) * FINE] = layer.square(lat, lon, FINE)
    print(f'{sum(w.cog.remote.bytes for w in layers.values()) / 1e6:.0f} MB read in {time.time() - start:.0f} s', flush=True)
    return out


def point_area():
    """km² of one map point, by row."""
    lat = np.radians(NORTH - (np.arange((NORTH - SOUTH) * FINE) + 0.5) / FINE)
    return 110.57 * 111.32 / FINE ** 2 * np.cos(lat)


def windiest(speed, share=world.TOP):
    n = max(1, round(len(speed) * share))
    return np.argpartition(speed, len(speed) - n)[-n:]


def summarise(where, speed, cf):
    top = windiest(speed[where])
    return {'ws': speed[where].mean(), 'wsTop': speed[where][top].mean(),
            'cf': {t: {'typical': v[where].mean(), 'top': v[where][top].mean()} for t, v in cf.items()}}


def pack(planes):
    """Bytes as steps from the neighbour on the left, which compresses well."""
    stack = np.stack(planes).astype(np.uint8)
    steps = np.diff(stack, axis=2, prepend=np.zeros((*stack.shape[:2], 1), np.uint8))
    return gzip.compress(steps.astype(np.uint8).tobytes(), 9, mtime=0)


def zoom(key, mask, speed, cf, layers):
    """Wind, capacity factors, height (2 bytes), and province + steep flag."""
    _, south, west, _ = REGIONS[key]
    size = round(SPAN * FINE)
    r, c = round((NORTH - south - SPAN) * FINE), round((west - WEST) * FINE)
    cut = slice(r, r + size), slice(c, c + size)
    here = mask[cut] > 0

    def steps(values, step):
        return np.where(here, np.clip(np.round(np.nan_to_num(values[cut]) / step), 0, 255), 0)
    # Wind is rounded down, so land counted as 6 m/s or more really is.
    wind = np.where(here, np.clip(np.floor(np.nan_to_num(speed[cut]) / SPEED_STEP + 1e-4), 0, 255), 0)
    # 0 is the sea; land starts at 1.
    height = np.round(np.nan_to_num(layers['height'][cut], nan=0)).clip(0, 65000)
    steep = (np.nan_to_num(layers['rugged'][cut]) > world.RUGGED) & here
    return pack([wind, *(steps(cf[t], CF_STEP) for t in TURBINES),
                 height // 256, height % 256, mask[cut], steep])


def build(curves):
    """Returns the contents of thailand.json and the zoom files by name."""
    found = provinces()
    mask = province_mask(found)
    ratios = world.month_ratios()
    layers = read(mask)
    ok = (mask > 0) & (layers['a'] > 0) & (layers['k'] > 0) & (layers['density'] > 0)
    print(f'{ok.sum() / (mask > 0).sum():.2%} of the land has wind data')
    mask[~ok] = 0
    a, k = np.where(ok, layers['a'], 1), np.where(ok, layers['k'], 2)
    speed = mean_speed(a, k)
    scale = equivalent_scale(a, np.where(ok, layers['density'], 1.2))
    tables = {n: capacity_table(*curve) for n, curve in curves.items()}
    cf = {n: (capacity(t, scale, k) * 100).astype(np.float32) for n, t in tables.items()}
    area = np.broadcast_to(point_area()[:, None], mask.shape)

    def months(where, lat, lon):
        m = capacity(tables['V80'], scale[where].mean() * cell_months(ratios, lat - 0.5, lon - 0.5), np.full(12, k[where].mean()))
        return [int(round(v)) for v in m / m.mean() * 100]

    cells, blocks, step = [], {}, CELL / FINE
    for row in range(mask.shape[0] // CELL):  # from the south
        for col in range(mask.shape[1] // CELL):
            top = mask.shape[0] - (row + 1) * CELL
            part = slice(top, top + CELL), slice(col * CELL, (col + 1) * CELL)
            own = mask[part]
            if (own > 0).mean() < world.MIN_LAND:
                continue
            inside = own > 0
            s = summarise(inside, speed[part], {t: v[part] for t, v in cf.items()})
            cells.append({**s, 'row': row, 'col': col, 'owner': int(np.bincount(own[inside]).argmax()) - 1,
                          'rugged': int(np.mean(np.nan_to_num(layers['rugged'][part][inside]) > world.RUGGED) > 0.5)})
            b = (row // BLOCK, col // BLOCK)
            if b not in blocks:
                size = BLOCK * CELL
                bottom = mask.shape[0] - b[0] * size
                square = slice(max(0, bottom - size), bottom), slice(b[1] * size, (b[1] + 1) * size)
                inside = np.nonzero(ok[square])
                where = inside[0] + square[0].start, inside[1] + square[1].start
                blocks[b] = months(where, SOUTH + (b[0] + 0.5) * BLOCK * step, WEST + (b[1] + 0.5) * BLOCK * step)
    print(f'{len(cells)} cells, {len(blocks)} blocks of months')

    def rounded(s):
        return {'ws': round(float(s['ws']), 2), 'wsTop': round(float(s['wsTop']), 2),
                'cf': {t: {land: round(float(v), 1) for land, v in x.items()} for t, x in s['cf'].items()}}

    def windy(where):
        return {str(limit): round(float(area[where][speed[where] >= limit].sum()), 1) for limit in WINDY}
    table = []
    for i, f in enumerate(found):
        where = np.nonzero(mask == i + 1)
        info = f['properties']
        mean = np.average([blocks[c['row'] // BLOCK, c['col'] // BLOCK] for c in cells if c['owner'] == i] or
                          [months(where, NORTH - where[0].mean() / FINE, WEST + where[1].mean() / FINE)], axis=0)
        table.append({'name': info['name'], 'thai': info['thai'], 'region': REGION[info['name']],
                      'km2': round(float(area[where].sum())), 'official': round(info['km2']), 'windy': windy(where), 'height': int(np.median(np.nan_to_num(layers['height'][where])[windiest(speed[where])])),
                      'months': [int(round(v)) for v in mean], **rounded(summarise(where, speed, cf))})
    everywhere = np.nonzero(ok)

    def column(key, digits=0):
        return [round(float(c[key]), digits) if digits else c[key] for c in cells]
    files = {key: zoom(key, mask, speed, cf, layers) for key in REGIONS}
    return {
        'built': datetime.date.today().isoformat(), 'west': WEST, 'south': SOUTH, 'step': step,
        'country': {'km2': round(float(area[everywhere].sum())), 'windy': windy(everywhere), **rounded(summarise(everywhere, speed, cf))},
        'provinces': table,
        'cells': {
            'owner': column('owner'), 'row': column('row'), 'col': column('col'), 'ws': column('ws', 1), 'wsTop': column('wsTop', 1),
            'cf': {t: {land: [round(float(c['cf'][t][land]), 1) for c in cells] for land in ('typical', 'top')} for t in TURBINES},
            'rugged': column('rugged'),
        },
        'block': BLOCK,
        'months': {f'{r},{c}': m for (r, c), m in blocks.items()},
        'zoom': {
            'span': SPAN, 'size': round(SPAN * FINE), 'speedStep': SPEED_STEP, 'cfStep': CF_STEP,
            'regions': [{'id': key, 'name': name, 'south': s, 'west': w, 'slice': cut} for key, (name, s, w, cut) in REGIONS.items()],
        },
    }, files


# --- Real wind farms -------------------------------------------------------

OVERPASS = 'https://overpass-api.de/api/interpreter'
QUERY = '''[out:json][timeout:120];area["ISO3166-1"="TH"][admin_level=2]->.t;
(node["generator:source"="wind"](area.t);way["generator:source"="wind"](area.t););out center tags;'''
# Name, position, reach in degrees, and (rotor m, hub m, kW) where published
# but missing from the map. Real output is given as capacity factor, %.
PLACES = [
    ('Huai Bong', 15.25, 101.47, 0.22, None),
    ('Lam Takhong', 14.817, 101.558, 0.03, (116, 94, 2000)),
    ('Khao Kho', 16.695, 100.985, 0.05, None),
    ('Mukdahan', 16.377, 104.417, 0.05, None),
    ('Chaiyaphum', 15.603, 101.538, 0.05, None),
    ('Chaiyaphum east', 15.639, 101.670, 0.06, None),
    ('Sikhio', 14.95, 101.445, 0.06, None),
    ('Southern coast', 8.02, 100.3, 0.35, None),
]
REAL = {
    # 45.11, 67.72 and 71.14 GWh from 24 MW: Vangtook et al. (EGAT), T&D World, 2023.
    'Lam Takhong': {'years': [['2018', 21.9], ['2019', 32.8], ['2020', 31.4]]},
    # Asian Development Bank, XARR 48233-001, 2020. 80.96 MW made over 120 GWh
    # in each year, and 325 GWh "from 2017 to 2019". Its CO2 saving for the same
    # work runs to June 2019; over 2.5 years that is 130 GWh a year.
    'Chaiyaphum': {'years': [['yearly minimum', 16.9], ['2017 to June 2019', 18.3]], 'wind': 5.4},
}
# IRENA statistical profile, September 2025: 3,521 GWh in 2023 from 1,544 MW.
NATION = {'gwh': 3521, 'mw': 1544, 'year': 2023}


def number(text):
    try:
        value = float(text.replace('MW', '').replace('kW', '').strip())
        return value if 'kW' in text else value * 1000
    except (AttributeError, ValueError):
        return None


def farms(curve):
    """`curve(rotor, hub, kw)` gives (speeds, power) of a generic turbine."""
    for wait in (0, 10, 30, 60):  # often busy for a moment
        time.sleep(wait)
        r = requests.post(OVERPASS, data={'data': QUERY}, timeout=180, headers={'User-Agent': 'wind-atlas-build/1.0'})
        if r.ok and r.headers.get('Content-Type', '').startswith('application/json'):
            break
    r.raise_for_status()
    turbines = []
    for e in r.json()['elements']:
        at, tags = e.get('center', e), e['tags']
        size = tags.get('rotor:diameter'), tags.get('height:hub')
        spec = (float(size[0]), float(size[1]), number(tags.get('generator:output:electricity'))) if all(size) else None
        place = next((i for i, (_, lat, lon, reach, _) in enumerate(PLACES) if abs(at['lat'] - lat) < reach and abs(at['lon'] - lon) < reach), None)
        turbines.append({'lat': at['lat'], 'lon': at['lon'], 'place': place, 'kw': number(tags.get('generator:output:electricity')),
                         'spec': spec if spec and spec[2] else None})
    # Leaves out two older 1.25 MW machines at Lam Takhong: the 12 of 2 MW are
    # the farm in the article.
    for t in turbines:
        published = PLACES[t['place']][4] if t['place'] is not None else None
        if t['spec'] is None and published and t['kw'] == published[2]:
            t['spec'] = published
    layers = {**{n: Window(*LAYERS[n]) for n in ('a', 'k', 'density')}, 'a150': Window(*A_150M)}
    squares = collections.defaultdict(list)
    for t in turbines:
        squares[int(t['lat']), int(t['lon'])].append(t)
    tables = {}
    with ThreadPoolExecutor(4) as pool:
        for (lat, lon), here in squares.items():
            wind = {}
            for name, layer in layers.items():
                layer.prepare(lat, [lon], pool)
                wind[name] = layer.square(lat, lon, FINE)
            for t in here:
                at = int((lat + 1 - t['lat']) * FINE), int((t['lon'] - lon) * FINE)
                a, k, density, a150 = (float(wind[n][at]) for n in ('a', 'k', 'density', 'a150'))
                t['ws'] = float(mean_speed(a, k))
                if t['spec']:
                    rotor, hub, kw = t['spec']
                    if t['spec'] not in tables:
                        tables[t['spec']] = capacity_table(*curve(rotor, hub, kw))
                    at_hub = a * (a150 / a) ** (np.log(hub / 100) / np.log(1.5))
                    t['cf'] = float(capacity(tables[t['spec']], np.array([equivalent_scale(at_hub, density)]), np.array([k]))[0]) * 100

    def average(group):
        known = [t for t in group if t['spec']]
        if not known:
            return None
        return round(float(np.average([t['cf'] for t in known], weights=[t['spec'][2] for t in known])), 1)
    out = []
    for i, (name, lat, lon, _, _) in enumerate(PLACES):
        group = [t for t in turbines if t['place'] == i]
        out.append({'name': name, 'lat': lat, 'lon': lon, 'turbines': len(group), 'ws': round(float(np.mean([t['ws'] for t in group])), 2),
                    'cf': average(group), 'known': sum(t['spec'] is not None for t in group), **({'real': REAL[name]} if name in REAL else {})})
    known = sum(t['spec'][2] for t in turbines if t['spec']) / 1000
    return {
        'built': datetime.date.today().isoformat(), 'source': '© OpenStreetMap contributors, ODbL 1.0 (turbine positions and sizes)',
        'nation': {**NATION, 'knownMw': round(known), 'cf': average(turbines)},
        'farms': out, 'turbines': [[round(t['lat'], 4), round(t['lon'], 4)] for t in turbines],
    }
