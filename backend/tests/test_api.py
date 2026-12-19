import base64
import copy

import numpy as np
import pandas as pd
import pytest
import requests

from app import create_app
from app.services import wind_resource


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
        }})

    monkeypatch.setattr(wind_resource.requests, 'get', fake)
    return calls


V80 = {'kind': 'preset', 'name': 'V80'}
PARAMETRIC = {'kind': 'customParametric', 'name': 'Mine', 'params': {
    'ratedKw': 3000, 'rotorDiameterM': 120, 'hubHeightM': 100, 'cutInMs': 3, 'ratedMs': 12, 'cutOutMs': 25}}
TABLE = {'kind': 'customTable', 'name': 'Mine', 'params': {
    'rotorDiameterM': 120, 'hubHeightM': 100, 'ws': [3, 8, 12, 25], 'powerKw': [0, 1200, 3000, 3000]}}


def farm(**changes):
    return {'lat': 55.5, 'lon': 7.9, 'turbine': V80, 'layout': [{'x': 0, 'y': 0}], 'wakeModel': 'NOJ', **changes}


ROW = [{'x': i * 400, 'y': 0} for i in range(3)]


def test_health(client):
    assert client.get('/').get_json() == {'service': 'windcatcher-api', 'status': 'ok'}


def test_catalog(client):
    presets = client.get('/turbines').get_json()
    assert [p['name'] for p in presets] == ['V80', 'V52', 'IEA37', 'LOWWIND', 'DTU10MW']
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
    ({'turbine': changed(PARAMETRIC, ratedMs=30)}, 'must increase'),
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
