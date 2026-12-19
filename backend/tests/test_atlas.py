"""The Atlas data against PyWake itself, through the code the page runs."""
import base64
import json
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
    assert stored['turbines'] == [atlas.turbine_entry(n) for n in atlas.LAB_TURBINES]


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
    assert world['probe'] == atlas.world_probe(), 'run scripts/build_atlas.py world'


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
    assert thai['probe'] == atlas.world_probe(), 'run scripts/build_atlas.py thailand'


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
    assert len(farms['turbines']) > 500 and 'OpenStreetMap' in farms['source']
