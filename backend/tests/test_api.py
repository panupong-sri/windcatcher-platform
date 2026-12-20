import base64
import copy
import json

import numpy as np
import pandas as pd
import pytest
import requests

from app import create_app
from app.services import pywake_calc, site_details, wind_resource
from app.services.pywake_calc import annual_energy_gwh
from app.services.wind_turbines import PRESETS, build_turbine_from_spec


@pytest.fixture
def client():
    app = create_app('development')
    app.config['PROPAGATE_EXCEPTIONS'] = False
    wind_resource._fetch_raw.cache_clear()
    yield app.test_client()
    wind_resource._fetch_raw.cache_clear()


class Answer:
    def __init__(self, body, status=200):
        self.body, self.status_code, self.ok = body, status, status < 400

    def json(self):
        if self.body is None:
            raise ValueError('not JSON')
        return self.body


@pytest.fixture
def weather(monkeypatch):
    """Three years of made-up wind, mostly from the west."""
    calls = []

    def fake(url, params, timeout):
        calls.append(params)
        idx = pd.date_range(params['start_date'], params['end_date'] + ' 23:00', freq='h')
        rng = np.random.default_rng(1)
        ws100 = rng.weibull(2, len(idx)) * 9
        wd = rng.normal(270, 30, len(idx)) % 360
        return Answer({'hourly': {
            'time': idx.strftime('%Y-%m-%dT%H:%M').tolist(),
            'wind_speed_10m': (ws100 * 0.7).tolist(), 'wind_direction_10m': wd.tolist(),
            'wind_speed_100m': ws100.tolist(), 'wind_direction_100m': wd.tolist(),
            # About 1.225 kg/m3 at 100 m.
            'temperature_2m': [10.0] * len(idx), 'surface_pressure': [1005.0] * len(idx),
        }})

    monkeypatch.setattr(wind_resource.requests, 'get', fake)
    return calls


V80 = {'kind': 'preset', 'name': 'V80'}
PARAMETRIC = {'kind': 'customParametric', 'name': 'Mine', 'params': {
    'ratedKw': 3000, 'rotorDiameterM': 120, 'hubHeightM': 100, 'cutInMs': 3, 'cutOutMs': 25}}
TABLE = {'kind': 'customTable', 'name': 'Mine', 'params': {
    'rotorDiameterM': 120, 'hubHeightM': 100, 'ws': [3, 8, 12, 25], 'powerKw': [0, 1200, 3000, 3000]}}


def farm(**changes):
    return {'lat': 55.5, 'lon': 7.9, 'turbine': V80, 'layout': [{'x': 0, 'y': 0}], 'wakeModel': 'NOJ', **changes}


ROW = [{'x': i * 400, 'y': 0} for i in range(3)]


def test_health(client):
    assert client.get('/').get_json() == {'service': 'windcatcher-api', 'status': 'ok'}


def test_catalog(client):
    presets = client.get('/turbines').get_json()
    assert [p['name'] for p in presets] == ['V80', 'V52', 'IEA37', 'LOWWIND', 'DTU10MW', 'GEN2L', 'GEN2S', 'GEN4L', 'GEN4S', 'GEN6L', 'GEN6S']
    assert [p['name'] for p in presets if not p['recommend']] == ['IEA37']
    assert all(p['windClass'] in ('I', 'II', 'III') for p in presets)
    assert next(p for p in presets if p['name'] == 'GEN4L')['spec']['ratedKw'] == pytest.approx(4000, rel=0.001)
    detail = client.get('/turbines/V80').get_json()
    assert detail['spec']['ratedKw'] == 2000 and detail['spec']['rotorDiameterM'] == 80
    assert len(client.get('/wake-models').get_json()) == 4
    assert client.get('/turbines/nope').status_code == 404


def test_resource(client, weather):
    res = client.get('/resource?lat=55.5&lon=7.9&hub_height=100')
    body = res.get_json()
    assert body['dataYears'] == [2021, 2023]
    assert sum(s['freqPct'] for s in body['sectors']) == pytest.approx(100, abs=0.1)
    assert max(body['sectors'], key=lambda s: s['freqPct'])['dirDeg'] == 270
    assert body['weibullK'] == pytest.approx(2, abs=0.1)
    assert 's-maxage' in res.headers['Cache-Control']


def test_weather_is_fetched_once_per_site(client, weather):
    client.get('/resource?lat=55.5&lon=7.9&hub_height=100')
    client.get('/resource?lat=55.5&lon=7.9&hub_height=80')
    client.post('/simulate', json=farm())
    assert len(weather) == 1


def test_one_turbine_has_no_wake_loss(client, weather):
    body = client.post('/simulate', json=farm()).get_json()
    assert body['wakeLossPct'] == 0
    assert 0 < body['farmAepGwh'] < 2.0 * 8.76
    assert sum(d['aepGwh'] for d in body['aepByWd']) == pytest.approx(body['farmAepGwh'], abs=0.01)
    assert sum(d['lostGwh'] for d in body['aepByWd']) == pytest.approx(body['farmAepNoWakeGwh'] - body['farmAepGwh'], abs=0.001)


@pytest.mark.parametrize('model', ['NOJ', 'Bastankhah', 'GCL', 'IEA37Gaussian'])
def test_row_along_the_wind_loses_energy(client, weather, model):
    body = client.post('/simulate', json=farm(layout=ROW, wakeModel=model)).get_json()
    assert body['wakeLossPct'] > 1
    west, _, east = body['perTurbine']
    assert east['wakeLossPct'] > west['wakeLossPct']  # wind comes mostly from the west


def test_flow_map_slows_wind_behind_the_turbine(client, weather):
    body = client.post('/flow-map', json=farm(ws=9, wd=270)).get_json()
    grid = np.array(body['wsEff'])
    assert grid.shape == (len(body['yGrid']), len(body['xGrid']))
    middle = grid[grid.shape[0] // 2]
    assert middle[0] == pytest.approx(9) and middle[-1] < 8.5


def test_flow_volume_matches_its_grid(client, weather):
    body = client.post('/flow-volume', json=farm(layout=ROW, ws=9, wd=270)).get_json()
    assert len(base64.b64decode(body['ratio'])) == body['nx'] * body['ny'] * body['nz']
    assert body['turbines'][0]['wsEff'] == 9 and body['turbines'][2]['wsEff'] < 9
    assert body['wakeLossPct'] > 0


@pytest.mark.parametrize('spec', [PARAMETRIC, TABLE])
def test_custom_turbine(client, weather, spec):
    preview = client.post('/turbines/custom/preview', json=spec).get_json()
    assert preview['spec']['ratedKw'] == 3000
    assert client.post('/simulate', json=farm(turbine=spec)).get_json()['farmAepGwh'] > 0


def changed(spec, **params):
    out = copy.deepcopy(spec)
    out['params'].update(params)
    return out


@pytest.mark.parametrize('change, message', [
    ({'lat': 95}, 'Latitude'),
    ({'lon': 'abc'}, 'Longitude'),
    ({'lat': None}, 'Latitude is missing'),
    ({'ti': float('nan')}, 'Turbulence'),
    ({'layout': []}, 'at least one'),
    ({'layout': [{'x': i * 100, 'y': 0} for i in range(61)]}, '60'),
    ({'layout': [{'x': 0, 'y': 0}, {'x': 0, 'y': 0}]}, 'same place'),
    ({'layout': [{'x': 0}]}, 'y position'),
    ({'layout': [5]}, 'position'),
    ({'turbine': None}, 'Choose a turbine'),
    ({'turbine': {'kind': 'preset', 'name': 'nope'}}, 'Unknown turbine'),
    ({'turbine': {'kind': 'preset', 'name': ['V80']}}, 'Unknown turbine'),
    ({'turbine': changed(PARAMETRIC, hubHeightM=50)}, 'Hub height'),
    ({'turbine': changed(PARAMETRIC, cutInMs=26)}, 'above the cut-in'),
    ({'turbine': changed(PARAMETRIC, rotorDiameterM=20)}, 'rotor is too small'),
    ({'atSea': 'yes'}, 'At sea'),
    ({'turbine': changed(TABLE, ws=[3, 3, 12, 25])}, 'must increase'),
    ({'turbine': changed(TABLE, ws=[3, 8])}, 'same columns'),
    ({'turbine': changed(TABLE, powerKw=[0, 0, 0, 0])}, 'above zero'),
    ({'wakeModel': 'nope'}, 'wake model'),
])
def test_bad_input_is_explained(client, weather, change, message):
    res = client.post('/simulate', json=farm(**change))
    assert res.status_code == 400
    assert message in res.get_json()['error']
    assert weather == []  # rejected before spending a weather request


def test_bad_json_and_bad_wind(client, weather):
    assert client.post('/simulate', data='{').status_code == 400
    assert client.post('/flow-map', json=farm(ws=0, wd=270)).status_code == 400
    assert client.get('/resource?lat=55').status_code == 400
    assert weather == []


@pytest.mark.parametrize('answer, message', [
    (Answer({'error': True, 'reason': 'Minutely API request limit exceeded.'}, 429), 'in a minute'),
    (Answer({'error': True, 'reason': 'Daily API request limit exceeded.'}, 429), 'tomorrow'),
    (Answer({}, 500), '500'),
    (Answer(None), 'unreadable'),
    (requests.ConnectionError(), "Can't reach"),
])
def test_weather_service_problems(client, monkeypatch, answer, message):
    def fake(*args, **kwargs):
        if isinstance(answer, Exception):
            raise answer
        return answer

    monkeypatch.setattr(wind_resource.requests, 'get', fake)
    res = client.get('/resource?lat=55.5&lon=7.9')
    assert res.status_code == 503
    assert message in res.get_json()['error']


def test_unexpected_errors_hide_details(client, weather, monkeypatch):
    def boom(*args, **kwargs):
        raise RuntimeError('secret path')

    monkeypatch.setattr('app.api.wind_simulation.run_simulation', boom)
    res = client.post('/simulate', json=farm())
    assert res.status_code == 500 and 'secret' not in res.get_json()['error']


SPECS = [{'kind': 'preset', 'name': name} for name in PRESETS] + [PARAMETRIC, TABLE]


@pytest.mark.parametrize('spec', SPECS, ids=lambda s: s['name'] + s['kind'])
def test_air_density(client, weather, spec):
    resource = wind_resource.get_wind_resource(55.5, 7.9, 100)
    wt, turbine, curve = build_turbine_from_spec(spec)
    thin, standard, dense = (annual_energy_gwh({**resource, 'airDensity': rho}, wt) for rho in (1.1, 1.225, 1.3))
    assert thin < standard < dense
    # Standard air leaves the curve alone. Other air moves neither rated power nor cut-out.
    ws = np.array(curve['ws'])
    plain = np.asarray(wt.power(ws))
    assert np.allclose(wt.power(ws, Air_density=1.225), plain)
    for rho in (1.1, 1.3):
        power = np.asarray(wt.power(ws, Air_density=rho))
        assert power.max() <= plain.max() * 1.0001
        above = ws >= turbine['ratedMs'] + 1
        assert np.allclose(power[above], plain[above])


@pytest.mark.parametrize('name', ['V80', 'DTU10MW'])
@pytest.mark.parametrize('mean', [5, 9])
def test_a_custom_turbine_works_like_the_real_one(client, weather, name, mean):
    resource = wind_resource.get_wind_resource(55.5, 7.9, 100)
    resource = {**resource, 'sectors': [{'dirDeg': 0, 'freqPct': 100, 'weibullA': mean / 0.886, 'weibullK': 2}]}
    real, spec, _ = build_turbine_from_spec({'kind': 'preset', 'name': name})
    custom, made, _ = build_turbine_from_spec(
        {'kind': 'customParametric', 'name': 'Mine', 'params': {**spec, 'cutInMs': 4, 'cutOutMs': 25, 'ratedMs': 99}})
    assert annual_energy_gwh(resource, custom) == pytest.approx(annual_energy_gwh(resource, real), rel=0.1)
    assert made['ratedKw'] == spec['ratedKw'] and 10 < made['ratedMs'] < 16
    # Thrust falls once the turbine runs at full power, so wakes weaken in strong wind.
    assert custom.ct(18) == pytest.approx(float(real.ct(18)), abs=0.05)
    table = {'rotorDiameterM': spec['rotorDiameterM'], 'hubHeightM': spec['hubHeightM'], 'ws': [3, 8, 13, 25],
             'powerKw': [float(p) / 1000 for p in real.power(np.array([3, 8, 13, 25]))]}
    pasted, *_ = build_turbine_from_spec({'kind': 'customTable', 'name': 'Mine', 'params': table})
    for ws in (6, 10, 18):
        assert pasted.ct(ws) == pytest.approx(float(real.ct(ws)), abs=0.12)


def test_wakes_last_longer_at_sea_and_turbulence_only_moves_larsen(client, weather):
    def loss(**changes):
        return client.post('/simulate', json=farm(layout=ROW, **changes)).get_json()['wakeLossPct']

    assert loss(atSea=True) > loss() * 1.1
    for model in ('NOJ', 'Bastankhah', 'IEA37Gaussian'):
        assert loss(wakeModel=model, ti=0.05) == loss(wakeModel=model, ti=0.15)
    assert loss(wakeModel='GCL', ti=0.05) > loss(wakeModel='GCL', ti=0.15)
    assert loss(wakeModel='GCL') == loss(wakeModel='GCL', atSea=True)


def test_every_route_knows_the_farm_is_at_sea(client, weather):
    grid = [{'x': 400 * (i % 3), 'y': 400 * (i // 3)} for i in range(9)]
    site = [{'x': x, 'y': y} for x, y in ((-900, -900), (1700, -900), (1700, 1700), (-900, 1700))]
    base = {'layout': grid, 'ws': 9, 'wd': 270, 'boundary': site, 'home': grid, 'targetMw': 8, 'lossLimit': 8,
            'pattern': 'square', 'spacingD': 5, 'turnDeg': 0, 'count': 4}
    for path, key in (('/simulate', 'wakeLossPct'), ('/flow-map', 'wakeLossPct'), ('/flow-volume', 'wakeLossPct'),
                      ('/optimize/turbine', 'options'), ('/optimize/limit', 'tried'), ('/optimize/spacing', 'turns'),
                      ('/optimize/improve', 'startLossPct'), ('/optimize/check', 'NOJ')):
        land, sea = (client.post(path, json=farm(**base, atSea=at_sea)) for at_sea in (False, True))
        assert land.status_code == sea.status_code == 200, path
        assert land.get_json()[key] != sea.get_json()[key], path


def test_air_density_from_weather():
    def rho(t, p, hub=0):
        return wind_resource._air_density({'temperature_2m': [t, None], 'surface_pressure': [p, None]}, hub)

    assert rho(15, 1013.25) == pytest.approx(1.225, abs=0.001)
    assert rho(30, 980) < 1.13
    assert rho(15, 1013.25, hub=100) == pytest.approx(1.213, abs=0.001)
    assert wind_resource._air_density({}, 100) == 1.225
    assert wind_resource._air_density({'temperature_2m': [None], 'surface_pressure': [None]}, 100) == 1.225


DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]


def energy(part):
    """MWh in an average year from the average hours of each month."""
    return (np.sum(part['hourKw'], axis=1) * DAYS).sum() / 1000


def test_both_wake_views_agree(client, weather):
    wind = {'ws': 8.5, 'wd': 270}
    flat, volume = (client.post(path, json=farm(layout=ROW, **wind)).get_json() for path in ('/flow-map', '/flow-volume'))
    assert flat['farmPowerKw'] == volume['farmPowerKw'] > 0
    assert flat['wakeLossPct'] == volume['wakeLossPct'] > 5
    assert volume['freePowerKw'] * 3 > volume['farmPowerKw']


def test_farm_details_add_up(client, weather):
    body = client.post('/simulate', json=farm(layout=ROW, siteDetails=True)).get_json()
    d = body['siteDetails']
    assert 'comparison' not in d and 'duration' not in d
    for t, part in zip(body['perTurbine'], d['turbines'], strict=True):
        assert np.sum(part['monthlyMwh']) / 3 == pytest.approx(t['aepGwh'] * 1000, rel=0.001)
    for key in ('hourKw', 'monthlyMwh', 'dailyKw'):
        assert np.allclose(np.sum([t[key] for t in d['turbines']], axis=0), d['farm'][key], rtol=0.01, atol=0.3)
    # The wind comes from the west, so the first turbine is free of wakes.
    losses = [np.mean(t['lossPct']) for t in d['turbines']]
    assert losses[0] < losses[1] and np.mean(d['farm']['lossPct']) == pytest.approx(body['wakeLossPct'], abs=1)


@pytest.mark.parametrize('model', ['NOJ', 'GCL'])
def test_hours_from_the_table_match_the_wake_model(client, weather, model):
    resource = wind_resource.get_wind_resource(55.5, 7.9, 70)
    df, *_ = wind_resource.hourly_wind(55.5, 7.9, 70)
    df = df.iloc[:1500]
    wt, _spec, _curve = build_turbine_from_spec(V80)
    kw, _free = site_details._hourly_power(df, resource, wt, ROW, model, 0.1, True)
    exact = pywake_calc.build_wf_model(model, pywake_calc.build_site(resource), wt, at_sea=True)(
        [0, 400, 800], [0, 0, 0], wd=df['wd'].to_numpy(), ws=df['ws'].to_numpy(), time=np.arange(len(df)),
        Air_density=resource['airDensity']).Power.values / 1000
    assert kw.sum() == pytest.approx(exact.sum(), rel=0.005)


def test_a_calm_site_makes_nothing(client, weather, monkeypatch):
    idx = pd.date_range('2021-01-01', '2023-12-31 23:00', freq='h')
    table = pd.DataFrame({'ws': 1.0, 'wd': 90.0}, index=idx)
    monkeypatch.setattr(site_details, 'hourly_wind', lambda *a, **k: (table.copy(), None, 1.225))
    d = client.post('/simulate', json=farm(layout=ROW, siteDetails=True)).get_json()['siteDetails']
    assert np.sum(d['farm']['monthlyMwh']) == 0 and max(d['farm']['lossPct']) == 0


def test_a_big_farm_answer_is_small(client, weather):
    layout = [{'x': 500 * (i % 8), 'y': 500 * (i // 8)} for i in range(60)]
    body = client.post('/simulate', json=farm(layout=layout, siteDetails=True)).get_json()
    # Compact, as the browser saves it.
    assert len(json.dumps(body, separators=(',', ':'))) < 2e6


@pytest.mark.parametrize('spec', [V80, TABLE])
def test_site_details_add_up(client, weather, spec):
    body = client.post('/simulate', json=farm(turbine=spec, siteDetails=True)).get_json()
    d, mwh = body['siteDetails'], body['farmAepGwh'] * 1000
    assert energy(d['farm']) == pytest.approx(mwh, rel=0.001)
    assert np.sum(d['farm']['monthlyMwh']) / 3 == pytest.approx(mwh, rel=0.001)
    assert d['turbines'] == [] and max(d['farm']['lossPct']) == 0
    wind = d['wind']
    assert np.allclose(np.sum(wind['rosePct'], axis=(1, 2)), 100, atol=0.3)
    assert sum(wind['yearRosePct']) == pytest.approx(100, abs=0.1)
    low, mean, high = (np.array(wind[k]) for k in ('hourLowWs', 'hourWs', 'hourHighWs'))
    assert mean.shape == (12, 24) and (low < mean).all() and (mean < high).all()
    assert sum(d['duration'][k] for k in ('calmHours', 'stormHours', 'partHours', 'fullHours')) == pytest.approx(8760, abs=2)
    assert d['duration']['powerKw'] == sorted(d['duration']['powerKw'], reverse=True)
    assert 0.9 < d['energyScale'] < 1.1
    assert [len(y['ws']) for y in d['wind']['daily']] == [365] * 3
    chosen = [c for c in d['comparison'] if c['chosen']]
    assert len(chosen) == 1 and chosen[0]['aepGwh'] == pytest.approx(body['farmAepGwh'], abs=0.001)
    assert len(d['comparison']) == len(PRESETS) + (spec is not V80)
    assert len(weather) == 1


def test_site_details_only_on_request(client, weather):
    assert 'siteDetails' not in client.post('/simulate', json=farm()).get_json()


@pytest.mark.parametrize('lon, hour', [(100.5, 19), (-75, 7), (0, 12)])
def test_hours_are_solar_time(client, weather, monkeypatch, lon, hour):
    """Wind only at 12:00 UTC, from 350 and 10 degrees in turn."""
    idx = pd.date_range('2021-01-01', '2023-12-31 23:00', freq='h')
    noon = idx.hour == 12
    table = pd.DataFrame({'ws': np.where(noon, 12.0, 0.0), 'wd': np.where(idx.hour % 2, 350.0, 10.0)}, index=idx)
    monkeypatch.setattr(site_details, 'hourly_wind', lambda *a, **k: (table.copy(), None, 1.225))
    d = client.post('/simulate', json=farm(lon=lon, siteDetails=True)).get_json()['siteDetails']
    by_hour = np.sum(d['farm']['hourKw'], axis=0)
    assert by_hour[hour] > 0 and by_hour[hour] == pytest.approx(by_hour.sum())
    assert all(w < 5 or w > 355 for y in d['wind']['daily'] for w in y['wd'])  # not 180
