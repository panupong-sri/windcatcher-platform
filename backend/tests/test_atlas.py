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
