"""The Atlas data against PyWake itself, through the code the page runs."""
import base64
import json
import math
import subprocess
from pathlib import Path

import numpy as np
import pytest

from app.services import pywake_calc, wind_turbines
from scripts import build_atlas as atlas

ROOT = Path(__file__).resolve().parents[2]
FILE = json.loads((ROOT / 'public/atlas/layouts.json').read_text())
ROSES = {r['id']: r for r in json.loads((ROOT / 'public/atlas/roses.json').read_text())}


def run_page_code(body):
    script = f"""
      import {{ readFileSync }} from 'node:fs';
      import * as a from './lib/atlas/layout.ts';
      import * as w from './lib/atlas/wind.ts';
      const read = (n) => JSON.parse(readFileSync('public/atlas/' + n, 'utf8'));
      const farm = a.decode(read('layouts.json'));
      const roses = Object.fromEntries(read('roses.json').map((r) => [r.id, r]));
      console.log(JSON.stringify((() => {{ {body} }})()));
    """
    out = subprocess.run(['node', '--experimental-strip-types', '--no-warnings', '--input-type=module', '-e', script],
                         cwd=ROOT, capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


def farm_xy(layout, spacing, turn):
    x, y = (atlas.layout_points(layout, spacing) * 80.0).T
    a = np.deg2rad(turn)
    return x * np.cos(a) + y * np.sin(a), y * np.cos(a) - x * np.sin(a)


CASES = [
    ('huaibong', 'square', 5, 0, 'NOJ'), ('huaibong', 'stretched', 3, 37, 'Bastankhah'),
    ('hornsrev', 'staggered', 7, 112, 'GCL'), ('monsoon', 'row', 4, 5, 'IEA37Gaussian'),
    ('even', 'square', 9, 20, 'Bastankhah'), ('monsoon', 'stretched', 5, 90, 'GCL'),
]


@pytest.fixture(scope='module')
def page():
    cases = json.dumps([dict(zip(('rose', 'layout', 'spacing', 'turn', 'model'), c)) for c in CASES])
    return run_page_code(f"""return {cases}.map((c) => {{
      const free = a.freeEnergy(farm, roses[c.rose]);
      return {{ loss: a.turnCurve(farm, free, c)[c.turn], free: free.reduce((x, y) => x + y, 0) }};
    }});""")


@pytest.mark.parametrize('i', range(len(CASES)))
@pytest.mark.parametrize('step', [0.5, 0.25])
def test_matches_direct_pywake_run(page, i, step):
    rose, layout, spacing, turn, model = CASES[i]
    wf = pywake_calc.build_wf_model(model, pywake_calc.build_site(ROSES[rose], ti=atlas.TI),
                                    wind_turbines.build_preset_turbine(atlas.TURBINE))
    x, y = farm_xy(layout, spacing, turn)
    sim = wf(x, y, wd=np.arange(0, 360, step), ws=np.arange(3, 25.01, step))
    free = float(sim.aep(with_wake_loss=False).sum())
    assert page[i]['loss'] == pytest.approx(100 * (1 - float(sim.aep().sum()) / free), abs=0.2)
    assert page[i]['free'] == pytest.approx(free, rel=0.01)


@pytest.mark.parametrize('model', pywake_calc.WAKE_MODELS)
def test_wake_drawing_matches_pywake(model):
    x, y = farm_xy('square', 5, 20)
    rng = np.random.default_rng(1)
    px, py = rng.uniform(-14, 14, (2, 400))
    # Points right at a rotor are where the drawing is only a sketch.
    keep = np.min(np.hypot(px[:, None] - x / 80, py[:, None] - y / 80), axis=1) > 1.5
    px, py = px[keep], py[keep]
    drawn = run_page_code(f"""
      const field = a.wakeField(farm, '{model}', a.turned(farm, 'square', 5, 20), 250);
      const py = {py.tolist()};
      return {px.tolist()}.map((x, i) => field(x, py[i]));""")
    wt = wind_turbines.build_preset_turbine(atlas.TURBINE)
    sim = pywake_calc.build_wf_model(model, atlas.any_site(), wt)(x, y, wd=[250], ws=[atlas.MAP_WS])
    real = sim.flow_map(atlas.Points(px * 80, py * 80, np.full(len(px), 70.0))).WS_eff.values.ravel()
    off = np.abs(np.array(drawn) - (1 - real / atlas.MAP_WS))
    assert np.median(off) < 0.01
    assert np.quantile(off, 0.95) < 0.04


@pytest.mark.parametrize('model', pywake_calc.WAKE_MODELS)
def test_file_is_up_to_date(model):
    """Rerun `scripts/build_atlas.py layouts` if this fails."""
    size = len(atlas.DIRS) * len(atlas.WS)
    for layout in atlas.LAYOUTS:
        stored = np.frombuffer(base64.b64decode(FILE['loss'][model][layout]), dtype=np.uint8)
        fresh = np.round(atlas.loss_table(model, layout, 5).ravel() * 255)
        at = atlas.SPACINGS.index(5) * size
        assert np.abs(stored[at:at + size] - fresh).max() <= 1


def test_turbine_file_is_up_to_date():
    """Rerun `scripts/build_atlas.py turbines` if this fails."""
    stored = json.loads((ROOT / 'public/atlas/turbines.json').read_text())
    assert stored['ws'] == atlas.CURVE_WS.tolist()
    for old, name in zip(stored['turbines'], atlas.LAB_TURBINES, strict=True):
        new = atlas.turbine_entry(name)
        # One rounding step, which can differ between computers.
        assert old.pop('powerKw') == pytest.approx(new.pop('powerKw'), abs=0.11)
        assert old == new


@pytest.mark.parametrize('cut_out', [18.4, 19.9, 24.25, 25, 30, 35])
def test_full_power_up_to_cut_out(cut_out):
    """Rounding in PyWake's speeds once let power fade out 0.1 m/s early."""
    wt, _spec, _curve = wind_turbines.build_parametric_turbine('x', 3350, 130, 110, 3, cut_out)
    assert wt.power(cut_out) == pytest.approx(3.35e6, rel=0.01)
    assert wt.power(cut_out + 0.01) == 0


@pytest.mark.parametrize('name', atlas.LAB_TURBINES)
def test_lab_turbines_are_realistic(name):
    """Share of the wind's power taken at 6 to 8 m/s, where real machines reach 40 to 50%."""
    wt = wind_turbines.build_preset_turbine(name)
    u = np.array([6.0, 7.0, 8.0])
    cp = wt.power(u) / (0.5 * 1.225 * np.pi * float(wt.diameter()) ** 2 / 4 * u ** 3)
    assert cp.min() > 0.4 and cp.max() < 0.5


@pytest.mark.parametrize('name', atlas.LAB_TURBINES)
@pytest.mark.parametrize('mean,k', [(5.2, 2.4), (9.5, 2.2)])
def test_wind_lab_energy_matches_pywake(name, mean, k):
    from math import gamma
    page = run_page_code(f"""
      const f = read('turbines.json');
      return w.energyMwh(w.year(f.ws, f.turbines.find((t) => t.id === '{name}'), {mean}, {k}));""")
    site = pywake_calc.build_site({'sectors': [{'freqPct': 100, 'weibullA': mean / gamma(1 + 1 / k), 'weibullK': k}]})
    sim = pywake_calc.build_wf_model('NOJ', site, wind_turbines.build_preset_turbine(name))(
        [0], [0], wd=[270], ws=np.arange(3, 25.01, 0.1))
    assert page == pytest.approx(1000 * float(sim.aep().sum()), rel=0.01)


# --- World map -------------------------------------------------------------

WORLD_PATH = ROOT / 'public/atlas/world.json'


@pytest.fixture(scope='module')
def world():
    pytest.importorskip('numcodecs')
    return json.loads(WORLD_PATH.read_text())


def test_world_map_uses_the_current_turbines(world):
    assert world['probe'] == pytest.approx(atlas.world_probe(), abs=0.0011), 'run scripts/build_atlas.py world'


@pytest.mark.parametrize('name', ['V80', 'LOWWIND'])
@pytest.mark.parametrize('a,k', [(5.0, 2.2), (8.0, 1.7), (11.5, 2.6)])
def test_world_energy_matches_pywake(name, a, k):
    pytest.importorskip('numcodecs')
    import world as builder
    wt = wind_turbines.build_preset_turbine(name)
    table = builder.capacity_table(atlas.CURVE_WS, np.array(atlas.turbine_entry(name)['powerKw']))
    site = pywake_calc.build_site({'sectors': [{'freqPct': 100, 'weibullA': a, 'weibullK': k}]}, ti=atlas.TI)
    ws = np.arange(0.125, 30, 0.25)
    sim = pywake_calc.build_wf_model('NOJ', site, wt)([0], [0], wd=[270], ws=ws)
    direct = float(sim.aep(normalize_probabilities=True).sum()) * 1e6 / (float(wt.power(15.0)) / 1000 * 8760)
    ours = float(builder.capacity(table, np.array([a]), np.array([k]))[0])
    assert ours == pytest.approx(direct, rel=0.01)


def test_thin_air_counts_as_slower_wind():
    pytest.importorskip('numcodecs')
    import world as builder
    assert builder.equivalent_scale(np.array([8.0]), np.array([1.225]))[0] == pytest.approx(8)
    # Power follows density × speed³.
    assert (builder.equivalent_scale(8.0, 0.98) / 8) ** 3 == pytest.approx(0.98 / 1.225)


def test_windiest_land_leaves_out_the_sea():
    pytest.importorskip('numcodecs')
    import world as builder
    a = np.full((200, 200), 6.0)
    a[:, 100:] = 12.0  # sea
    a[:20, :100] = 9.0  # a ridge on a tenth of the land
    land = np.zeros((200, 200), bool)
    land[:, :100] = True
    table = {'V80': builder.capacity_table(atlas.CURVE_WS, np.array(atlas.turbine_entry('V80')['powerKw']))}
    out = builder.measure(a, np.full_like(a, 2.0), np.full_like(a, 1.225), land, table)
    assert out['wsTop'] == pytest.approx(9 * np.sqrt(np.pi) / 2, rel=1e-3)
    assert out['ws'] == pytest.approx(6.3 * np.sqrt(np.pi) / 2, rel=1e-3)


def test_world_map_is_complete_and_sensible(world):
    cells = world['cells']
    n = len(cells['owner'])
    assert n > 14000 and len(world['countries']) > 160
    columns = [cells['row'], cells['col'], cells['ws'], cells['wsTop'], cells['rugged'], *cells['months'],
               *(c for t in cells['cf'].values() for c in t.values())]
    assert all(len(c) == n for c in columns)
    assert len(set(zip(cells['row'], cells['col']))) == n
    assert np.all(np.array(cells['wsTop']) >= np.array(cells['ws']))
    for t in cells['cf'].values():
        # Where storms stop the turbine, the windiest land can make less.
        worse = np.array(t['top']) < np.array(t['typical']) - 0.5
        assert worse.mean() < 0.01 and np.all(np.array(cells['wsTop'])[worse] > 11)
        assert max(t['top']) < 90
    assert np.array(cells['months']).mean(axis=0) == pytest.approx(np.full(n, 100), abs=0.6)


def test_atlas_files_stay_small():
    assert sum(p.stat().st_size for p in (ROOT / 'public/atlas').rglob('*') if p.is_file()) < 10e6


# --- Thailand ---------------------------------------------------------------

@pytest.fixture(scope='module')
def thai():
    return json.loads((ROOT / 'public/atlas/thailand.json').read_text())


def test_thailand_uses_the_current_turbines(thai):
    pytest.importorskip('numcodecs')
    assert thai['probe'] == pytest.approx(atlas.world_probe(), abs=0.0011), 'run scripts/build_atlas.py thailand'


def test_provinces_add_up_to_the_country(thai):
    country, provinces = thai['country'], thai['provinces']
    assert len(provinces) == 77
    # 513,120 km² officially, with inland water.
    assert country['km2'] == pytest.approx(513120, rel=0.01)
    assert sum(p['km2'] for p in provinces) == pytest.approx(country['km2'], rel=1e-3)
    for limit in ('6', '7'):
        assert sum(p['windy'][limit] for p in provinces) == pytest.approx(country['windy'][limit], rel=1e-3)
    mean = np.average([p['ws'] for p in provinces], weights=[p['km2'] for p in provinces])
    assert mean == pytest.approx(country['ws'], abs=0.02)


def test_provinces_have_their_official_size(thai):
    # Simplified borders once gave Amnat Charoen a quarter too much land, and the wrong provinces the windy ridges.
    for p in thai['provinces']:
        # Large reservoirs are left out, 2 to 4% of Kanchanaburi and Uttaradit.
        assert 0.96 * p['official'] - 20 < p['km2'] < 1.02 * p['official'] + 20, p['name']
        assert p['windy']['7'] <= p['windy']['6'] <= p['km2']


def test_zoom_regions_count_the_same_windy_land(thai):
    import gzip
    zoom, n = thai['zoom'], thai['zoom']['size']
    total = 0
    by_province = np.zeros(78)
    for region in zoom['regions']:
        steps = np.frombuffer(gzip.decompress((ROOT / f"public/atlas/zoom/{region['id']}.bin").read_bytes()), np.uint8).reshape(7, n, n)
        planes = np.cumsum(steps, axis=2, dtype=np.uint8)
        lat = np.radians(region['south'] + zoom['span'] * (1 - (np.arange(n) + 0.5) / n))
        area = np.broadcast_to((110.57 * 111.32 * (zoom['span'] / n) ** 2 * np.cos(lat))[:, None], (n, n))
        windy = planes[0] * zoom['speedStep'] >= 6 - 1e-6
        by_province += np.bincount(planes[5].ravel(), (area * windy).ravel(), 78)
    for i, p in enumerate(thai['provinces']):
        # Regions don't overlap, so no province can hold more windy land in them than in all.
        assert by_province[i + 1] <= p['windy']['6'] + 0.2, p['name']
        total += by_province[i + 1]
    amnat = next(i for i, p in enumerate(thai['provinces']) if p['name'] == 'Amnat Charoen')
    assert by_province[amnat + 1] == pytest.approx(thai['provinces'][amnat]['windy']['6'], abs=0.2)  # lies wholly inside one
    assert 0 < total < thai['country']['windy']['6']


def test_thailand_agrees_with_the_world_map(thai, world):
    home = [c['iso'] for c in world['countries']].index('THA')
    mine = np.array(world['cells']['owner']) == home
    assert np.array(world['cells']['ws'])[mine].mean() == pytest.approx(thai['country']['ws'], abs=0.15)
    cf = np.array(world['cells']['cf']['LOWWIND']['typical'])[mine].mean()
    assert cf == pytest.approx(thai['country']['cf']['LOWWIND']['typical'], abs=1)


def test_zoom_files_survive_packing():
    pytest.importorskip('numcodecs')
    import gzip
    import thailand
    planes = np.random.default_rng(1).integers(0, 256, (7, 12, 12))
    steps = np.frombuffer(gzip.decompress(thailand.pack(planes)), np.uint8).reshape(7, 12, 12)
    assert np.array_equal(np.cumsum(steps, axis=2, dtype=np.uint8), planes)


def test_farm_comparison_matches_its_sources():
    farms = json.loads((ROOT / 'public/atlas/farms.json').read_text())
    by_name = {f['name']: f for f in farms['farms']}
    lam = [v for _, v in by_name['Lam Takhong']['real']['years']]
    # The article gives 21.92, 32.83 and 31.43% itself; its GWh give the same within a point.
    assert lam == pytest.approx([gwh * 1e5 / (24 * 8760) for gwh in (45.11, 67.72, 71.14)], abs=2.5)
    assert [v for _, v in by_name['Chaiyaphum']['real']['years']] == pytest.approx([gwh * 1e5 / (80.96 * 8760) for gwh in (120, 130)], abs=0.1)
    # The two old 1.25 MW machines are not part of the farm in the article.
    assert (by_name['Lam Takhong']['turbines'], by_name['Lam Takhong']['known']) == (14, 12)
    assert len(farms['turbines']) > 500 and 'OpenStreetMap' in farms['source']


# --- Day and night ----------------------------------------------------------

def test_daily_pattern_uses_solar_time_and_the_power_curve():
    import pandas as pd
    index = pd.date_range('2021-01-01', '2021-12-31 23:00', freq='h')
    # Wind only at 12:00 UTC, which is 19:00 at 105 degrees east.
    wind = pd.DataFrame({10: 2.0, 100: np.where(index.hour == 12, 10.0, 0.0)}, index=index)
    out = atlas.daily_pattern(wind, 105, np.array(atlas.turbine_entry('V80')['powerKw']))
    energy = np.array(out['energy'])
    assert energy.shape == (12, 24)
    assert np.all(energy[:, 19] == 2400) and energy.sum() == 12 * 2400
    assert out['ws100'][19] == 10 and out['ws10'] == [2.0] * 24


def test_daily_file_is_up_to_date():
    daily = json.loads((ROOT / 'public/atlas/daily.json').read_text())
    assert daily['powerKw'] == pytest.approx(atlas.turbine_entry('V80')['powerKw'], abs=0.11), 'run scripts/build_atlas.py daily'
    assert daily['years'] == list(atlas.DAILY_YEARS)
    assert [p['id'] for p in daily['places']] == list(atlas.DAILY_SITES)
    for p in daily['places']:
        assert np.shape(p['energy']) == (12, 24) and len(p['ws10']) == len(p['ws100']) == 24
        days = [31, 28.2, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
        assert np.average(np.mean(p['energy'], axis=1), weights=days) == pytest.approx(100, abs=0.5)
        assert np.mean(p['ws100']) > np.mean(p['ws10'])


def test_hours_match_the_wind_lab():
    hours = json.loads((ROOT / 'public/atlas/hours.json').read_text())
    assert hours['years'] == [2021, 2022, 2023]
    for p in hours['places']:
        speeds = np.frombuffer(base64.b64decode(p['speeds']), np.uint8) * hours['step']
        assert len(speeds) == 3 * 8760
        lab = ROSES[p['id']]['at100']
        assert speeds.mean() == pytest.approx(ROSES[p['id']].get('model', lab['mean']), abs=0.05)
        assert p['k'] == pytest.approx(lab['k'], abs=0.02)


SEA = json.loads((ROOT / 'public/atlas/sea.json').read_text())


def test_sea_file_matches_the_turbines_and_the_map():
    assert SEA['probe'] == pytest.approx(atlas.world_probe(), abs=0.0011)
    farm = next(f for f in json.loads((ROOT / 'public/atlas/farms.json').read_text())['farms'] if f['name'] == 'Huai Bong')
    assert SEA['places']['huaibong']['ws'] == pytest.approx(farm['ws'], abs=0.03)
    assert (ROOT / 'public/atlas/sea.json').stat().st_size < 200_000


@pytest.mark.parametrize('place', ['huaibong', 'hornsrev'])
def test_places_have_the_wind_of_the_map(place):
    rose = ROSES[place]
    farm = SEA['places'][place]
    assert rose['at100']['mean'] == farm['ws'] > rose['model']
    mean = sum(s['freqPct'] * s['weibullA'] * math.gamma(1 + 1 / s['weibullK']) for s in rose['sectors']) / sum(s['freqPct'] for s in rose['sectors'])
    assert mean * (100 / rose['height']) ** rose['at100']['shear'] == pytest.approx(farm['ws'], rel=0.02)
    # Applying it again changes nothing.
    assert atlas.map_level([rose]) == [rose]


# --- One big or many small --------------------------------------------------

@pytest.mark.parametrize('place, mw, density, tower, model', [
    ('huaibong', 40, 10, 'own', 'NOJ'), ('huaibong', 10, 5, 'same', 'Bastankhah'), ('hornsrev', 40, 3, 'same', 'GCL'),
])
def test_size_comparison_matches_direct_pywake_run(place, mw, density, tower, model):
    """The page averages wakes over directions first; here the farm is turned
    and each turn run with the place's whole wind rose."""
    script = f"""
      import {{ readFileSync }} from 'node:fs';
      import {{ register }} from 'node:module';
      // Lets Node find './wind' without its ending, as the page's bundler does.
      const hook = "export const resolve = (s, c, next) => next(s.startsWith('./') && !s.endsWith('.ts') ? s + '.ts' : s, c);";
      register('data:text/javascript,' + encodeURIComponent(hook));
      const {{ compare }} = await import(process.cwd() + '/lib/atlas/sizes.ts');
      const read = (n) => JSON.parse(readFileSync('public/atlas/' + n, 'utf8'));
      const rose = read('roses.json').find((r) => r.id === '{place}');
      console.log(JSON.stringify(compare(read('sizes.json'), read('turbines.json'), rose, {{ mw: {mw}, density: {density}, tower: '{tower}', model: '{model}' }})));
    """
    out = subprocess.run(['node', '--experimental-strip-types', '--no-warnings', '--input-type=module', '-e', script],
                         cwd=ROOT, capture_output=True, text=True)
    assert out.returncode == 0, out.stderr
    rose = ROSES[place]
    for row in json.loads(out.stdout):
        wt = wind_turbines.build_preset_turbine(row['id'])
        hub = float(wt.hub_height()) if tower == 'own' else 120
        up = (hub / rose['height']) ** rose['at100']['shear']
        site = pywake_calc.build_site({'sectors': [{**s, 'weibullA': s['weibullA'] * up} for s in rose['sectors']]}, ti=atlas.TI)
        wf = pywake_calc.build_wf_model(model, site, wt)
        x, y = (np.array(row['points']) * 1000 * (mw / density) ** 0.5).T
        gross = net = 0
        for turn in range(0, 360, 10):
            a = np.deg2rad(turn)
            sim = wf(x * np.cos(a) + y * np.sin(a), y * np.cos(a) - x * np.sin(a), wd=np.arange(0, 360, 2), ws=atlas.WS)
            gross += float(sim.aep(with_wake_loss=False).sum())
            net += float(sim.aep().sum())
        assert row['loss'] == pytest.approx(100 * (1 - net / gross), abs=0.3)
        scale = mw * 1e6 / (len(x) * float(wt.power(atlas.WS.astype(float)).max()))
        assert row['gross'] == pytest.approx(gross / 36 * scale, rel=0.01)
        assert len(x) > 1 or row['loss'] == 0


def test_wiki_curves_are_up_to_date():
    stored, fresh = json.loads((ROOT / 'components/wiki/figures/customCurves.json').read_text())['curves'], atlas.custom_curves()['curves']
    assert stored.keys() == fresh.keys()
    for name, curve in fresh.items():
        assert stored[name]['powerKw'] == pytest.approx(curve['powerKw'], abs=0.11), name
        assert stored[name]['ct'] == pytest.approx(curve['ct'], abs=0.0011), name


def test_size_file_is_up_to_date():
    sizes = json.loads((ROOT / 'public/atlas/sizes.json').read_text())
    for f in sizes['farms']:
        assert f['points'] == np.round(atlas.spread(atlas.SIZE_FARMS[f['mw']][f['turbine']]), 4).tolist()
        assert f['loss']['NOJ'][1] == pytest.approx(atlas.size_loss('NOJ', f['turbine'], f['mw'], sizes['densities'][1]), abs=1e-3)
        rated = float(wind_turbines.build_preset_turbine(f['turbine']).power(atlas.WS.astype(float)).max()) / 1e6
        assert len(f['points']) * rated == pytest.approx(f['mw'], rel=0.025)
