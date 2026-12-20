import numpy as np
import pytest

from app.services import farm_optimizer as fo, wind_resource
from app.services.wind_turbines import build_turbine_from_spec
from tests.test_api import TABLE, V80, client, farm, weather  # noqa: F401

# About 4.6 km2, with a notch in one side.
SITE = np.array([[0, 0], [2200, -300], [2900, 900], [1800, 1300], [1500, 2300], [200, 1700]], dtype=float) - [1400, 900]


def corners(xy=SITE):
    return [{'x': float(x), 'y': float(y)} for x, y in xy]


def ask(client, **changes):
    body = {'lat': 55.5, 'lon': 7.9, 'turbine': V80, 'wakeModel': 'NOJ', 'targetMw': 30, **changes}
    return client.post('/optimize/turbine', json=body)


def positions(option):
    return np.array([[p['x'], p['y']] for p in option['layout']])


def closest(xy):
    gaps = np.hypot(*(xy[:, None] - xy[None]).transpose(2, 0, 1))
    return gaps[~np.eye(len(xy), dtype=bool)].min()


@pytest.fixture
def v80(weather):  # noqa: F811
    wind_resource._fetch_raw.cache_clear()
    resource = wind_resource.get_wind_resource(55.5, 7.9, 70)
    return lambda model='NOJ': fo.Farm(resource, build_turbine_from_spec(V80)[0], model, 0.1)


@pytest.mark.parametrize('model', ['NOJ', 'Bastankhah', 'GCL', 'IEA37Gaussian'])
def test_turning_the_wind_equals_turning_the_farm(v80, model):
    f = v80(model)
    for pattern, count in (('staggered', 7), ('stretched', 10), ('row', 5)):
        xy = fo.block(pattern, 4, count) * f.diameter
        losses = f.loss_by_turn(xy)
        for turn in (0, 37, 200):
            assert losses[turn] == pytest.approx(f.loss(fo.turned(xy, turn)), abs=1e-6)


def test_land():
    square = np.array([[0, 0], [1000, 0], [0, 1000], [1000, 1000], [500, 500]], dtype=float)
    assert fo.polygon_area(fo.hull(square)) == 1e6
    assert fo.land_m2(square, 100) == pytest.approx(1e6 + 4000 * 100 + np.pi * 1e4)
    assert fo.land_m2(square[:1], 100) == pytest.approx(np.pi * 1e4)
    assert fo.land_m2(square[:2], 100) == pytest.approx(2000 * 100 + np.pi * 1e4)
    # Only half of it belongs to the site.
    half = np.array([[-500, -500], [500, -500], [500, 1500], [-500, 1500]], dtype=float)
    assert fo.land_m2(square, 100, half) == pytest.approx(fo.land_m2(square, 100) / 2, rel=0.02)


def test_the_results_use_the_same_land(client, weather):  # noqa: F811
    site = corners()
    for extra in ({}, {'boundary': site, 'setbackTips': 2}):
        option = ask(client, **extra).get_json()['options'][0]
        sim = client.post('/simulate', json=farm(layout=option['layout'], **extra)).get_json()
        assert sim['landKm2'] == pytest.approx(option['landKm2'], rel=0.01)
    # One turbine outside the site: nothing is cut away.
    alone = client.post('/simulate', json=farm(layout=[{'x': 1e4, 'y': 1e4}], boundary=site)).get_json()
    assert alone['landKm2'] == pytest.approx(np.pi * alone['setbackM'] ** 2 / 1e6, abs=1e-4)
    assert client.post('/simulate', json=farm(setbackTips=11)).status_code == 400


def test_blocks_keep_their_land_and_distance():
    for pattern in fo.PATTERNS:
        xy = fo.block(pattern, 6, 12)
        assert len(xy) == 12 and closest(xy) >= 3
    within, between, _ = fo._steps('stretched2', 6)
    assert within * between == pytest.approx(36) and between == pytest.approx(2 * within)


@pytest.mark.parametrize('model', ['NOJ', 'Bastankhah'])
def test_open_land(client, weather, model):  # noqa: F811
    body = ask(client, wakeModel=model).get_json()
    assert body['count'] == 15 and body['mw'] == 30
    for pattern in fo.PATTERNS:
        rows = [o for o in body['options'] if o['pattern'] == pattern]
        assert [r['spacingD'] for r in rows] == sorted(r['spacingD'] for r in rows)
        assert all(a['lossPct'] > b['lossPct'] and a['landKm2'] < b['landKm2'] for a, b in zip(rows, rows[1:]))
        assert all(closest(positions(r)) >= 240 - 0.2 for r in rows)
    # Wind from the west: a row stands north to south.
    row = positions(next(o for o in body['options'] if o['pattern'] == 'row'))
    assert np.ptp(row[:, 1]) > 5 * np.ptp(row[:, 0])
    # The simulator gives the same answer.
    option = body['options'][4]
    sim = client.post('/simulate', json=farm(layout=option['layout'], wakeModel=model)).get_json()
    assert sim['wakeLossPct'] == pytest.approx(option['lossPct'], abs=0.02)
    assert sim['farmAepGwh'] == pytest.approx(body['oneGwh'] * 15 * (1 - option['lossPct'] / 100), rel=0.001)


def test_in_a_site(client, weather):  # noqa: F811
    body = ask(client, boundary=corners()).get_json()
    assert {o['pattern'] for o in body['options']} >= {'square', 'staggered', 'stretched'}
    assert body['mostInSite'] is None
    for o in body['options']:
        xy = positions(o)
        assert len(xy) == 15 and closest(xy) >= 240 - 0.2
        assert fo.allowed(xy, SITE, body['setbackM'] - 0.2).all()
        assert o['landKm2'] <= fo.polygon_area(SITE) / 1e6
        assert o['lossPct'] > 0


def test_site_too_small(client, weather):  # noqa: F811
    small = corners(SITE * 0.7)
    body = ask(client, boundary=small, targetMw=100).get_json()
    most = body['mostInSite']
    assert body['options'] == [] and 5 < most < 50
    assert ask(client, boundary=small, targetMw=most * 2).get_json()['options']
    tiny = ask(client, boundary=corners(SITE / 50)).get_json()
    assert tiny['options'] == [] and tiny['mostInSite'] == 0


def test_count(client, weather):  # noqa: F811
    one = ask(client, targetMw=0.5).get_json()
    assert one['count'] == 1 and len(one['options']) == 1 and one['options'][0]['lossPct'] == 0
    assert len(ask(client, targetMw=0.5, boundary=corners()).get_json()['options']) == 1
    assert {o['pattern'] for o in ask(client, targetMw=4).get_json()['options']} == {'row'}
    many = ask(client, targetMw=500).get_json()
    assert many['count'] == 250 and many['options'] == []
    assert ask(client, turbine=TABLE, targetMw=9).get_json()['count'] == 3


@pytest.mark.parametrize('change, message', [
    ({'targetMw': None}, 'Farm size'),
    ({'targetMw': 0}, 'Farm size'),
    ({'setbackTips': -1}, 'Setback'),
    ({'boundary': corners()[:2]}, '3 to 50'),
    ({'boundary': [5, 5, 5]}, '3 to 50'),
    ({'boundary': [{'x': 0, 'y': 0}, {'x': 9, 'y': 9}, {'x': 9, 'y': 0}, {'x': 0, 'y': 9}]}, 'crosses itself'),
    ({'boundary': [{'x': i, 'y': i} for i in range(4)]}, 'enclose'),
    ({'boundary': corners(SITE * 20)}, '500 km²'),
    ({'turbine': None}, 'Choose a turbine'),
])
def test_bad_input(client, weather, change, message):  # noqa: F811
    res = ask(client, **change)
    assert res.status_code == 400 and message in res.get_json()['error']
    assert weather == []


def post(client, path, **changes):
    return client.post(f'/optimize/{path}', json={'lat': 55.5, 'lon': 7.9, 'turbine': V80, 'wakeModel': 'NOJ', **changes})


@pytest.mark.parametrize('count', range(3, 61))
@pytest.mark.parametrize('pattern', ['square', 'staggered', 'stretched', 'stretched2'])
def test_a_grid_is_never_a_line(pattern, count):
    size = np.ptp(fo.block(pattern, 5, count), axis=0)
    assert size.min() > 0
    if count > 4:
        assert size.max() / size.min() < 3.01  # two rows of four


def test_spacing_and_angle(client, weather):  # noqa: F811
    option = next(o for o in ask(client).get_json()['options'] if o['pattern'] == 'square' and o['spacingD'] == 5)
    case = {'pattern': 'square', 'spacingD': 5, 'turnDeg': option['turnDeg'], 'count': 15}
    body = post(client, 'spacing', **case).get_json()
    at = body['steps'].index(5)
    assert body['cells'][at][at]['lossPct'] == pytest.approx(option['lossPct'], abs=0.01)
    assert body['cells'][at][at]['landKm2'] == pytest.approx(option['landKm2'], abs=0.001)
    assert body['cells'][0][0]['lossPct'] > body['cells'][-1][-1]['lossPct']
    assert len(body['turns']) == 360
    assert min(t['lossPct'] for t in body['turns']) == pytest.approx(option['lossPct'], abs=0.001)
    assert post(client, 'spacing', **{**case, 'pattern': 'row'}).get_json()['cells'] is None


def test_spacing_in_a_site(client, weather):  # noqa: F811
    option = next(o for o in ask(client, boundary=corners()).get_json()['options'] if o['pattern'] == 'square')
    body = post(client, 'spacing', pattern='square', spacingD=option['spacingD'], turnDeg=option['turnDeg'], count=15, boundary=corners()).get_json()
    assert body['cells'][0][0] and body['cells'][-1][-1] is None  # too wide for the site
    here = next(t for t in body['turns'] if t['turnDeg'] == option['turnDeg'])
    assert here['lossPct'] == pytest.approx(option['lossPct'], abs=0.01)


@pytest.mark.parametrize('whole', [False, True])
def test_improving(client, weather, monkeypatch, whole):  # noqa: F811
    monkeypatch.setattr('app.api.optimizer.IMPROVE_SECONDS', 1.5)
    start = next(o for o in ask(client, boundary=corners()).get_json()['options'] if o['pattern'] == 'square' and o['spacingD'] == 4)
    now, loss = start['layout'], start['lossPct']
    for n in range(3):
        body = post(client, 'improve', layout=now, home=start['layout'], boundary=corners(), wholeSite=whole, round=n).get_json()
        assert body['startLossPct'] == pytest.approx(loss, abs=0.01)
        assert body['lossPct'] <= body['startLossPct']
        now, loss = body['layout'], body['lossPct']
    xy = np.array([[p['x'], p['y']] for p in now])
    assert loss < start['lossPct'] - 0.1
    assert len(xy) == 15 and closest(xy) >= 240 - 0.3
    assert fo.allowed(xy, SITE, 1.1 * 110 - 1.2).all()
    if not whole:
        assert body['landKm2'] <= start['landKm2'] + 0.01


def test_improving_needs_room(client, weather):  # noqa: F811
    row = [{'x': i * 300, 'y': 0} for i in range(5)]
    assert 'single row' in post(client, 'improve', layout=row, home=row).get_json()['error']
    assert 'at least 3' in post(client, 'improve', layout=row[:2], home=row[:2]).get_json()['error']
    assert post(client, 'spacing', pattern='nope').status_code == 400
    assert weather == []


def test_check_with_every_model(client, weather):  # noqa: F811
    row = [{'x': i * 400, 'y': 0} for i in range(3)]
    body = post(client, 'check', layout=row).get_json()
    assert set(body) == {'NOJ', 'Bastankhah', 'GCL', 'IEA37Gaussian'} and min(body.values()) > 1
    sim = client.post('/simulate', json=farm(layout=row, wakeModel='GCL')).get_json()
    assert body['GCL'] == pytest.approx(sim['wakeLossPct'], abs=0.02)


# --- what a drawn site can hold ---

NARROW = [(0, 0), (4000, 0), (4000, 900), (0, 900)]
ELL = [(0, 0), (2600, 0), (2600, 900), (900, 900), (900, 2600), (0, 2600)]


@pytest.mark.parametrize('site', [SITE, NARROW, ELL])
def test_the_most_matches_the_full_search(client, weather, site):
    found = post(client, 'limit', boundary=corners(site), lossLimit=8).get_json()
    assert 0 < found['count'] <= found['fits'] <= 60
    assert found['lossPct'] <= 8 and found['mw'] == found['count'] * 2
    assert [t['count'] for t in found['tried']] == sorted({t['count'] for t in found['tried']})

    def full(count):
        options = ask(client, boundary=corners(site), targetMw=count * 2).get_json()['options']
        return min((o['lossPct'] for o in options), default=None)
    assert full(found['count']) <= 8 + 0.01
    beyond = full(found['count'] + 2)
    assert beyond is None or beyond > 8


def test_a_higher_limit_never_holds_fewer(client, weather):
    counts = [post(client, 'limit', boundary=corners(), lossLimit=v).get_json()['count'] for v in (2, 5, 8, 12, 30)]
    assert counts == sorted(counts)


def test_the_most_on_tiny_and_huge_land(client, weather):
    tiny = post(client, 'limit', boundary=corners([(0, 0), (200, 0), (200, 200), (0, 200)]), lossLimit=8).get_json()
    assert (tiny['fits'], tiny['count'], tiny['mw'], tiny['tried']) == (0, 0, 0, [])
    huge = post(client, 'limit', boundary=corners(SITE * 8), lossLimit=12).get_json()
    assert huge['count'] == 60


def test_the_most_needs_a_site_and_a_limit(client, weather):
    assert post(client, 'limit', lossLimit=8).status_code == 400
    for bad in (None, 0, 31, 'x'):
        assert post(client, 'limit', boundary=corners(), lossLimit=bad).status_code == 400
