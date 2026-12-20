"""Checks on everything a visitor can send, before it reaches PyWake."""
import math

import numpy as np

from flask import request

from app.services.farm_optimizer import MAX_TURBINES, polygon_area
from app.services.pywake_calc import DEFAULT_WAKE_MODEL, WAKE_MODELS
from app.services.wind_turbines import PRESETS

MAX_OFFSET_M = 100_000
MAX_TABLE_ROWS = 500
MAX_CORNERS = 50
MAX_SITE_M2 = 500e6


class BadInput(ValueError):
    """Shown to the user as a 400 response."""


def number(source, key, label, low, high, default=None):
    value = source.get(key)
    if value is None:
        if default is None:
            raise BadInput(f'{label} is missing.')
        return default
    return _number(value, label, low, high)


def _number(value, label, low, high):
    try:
        if isinstance(value, bool):
            raise ValueError
        n = float(value)
    except (TypeError, ValueError):
        raise BadInput(f'{label} must be a number.') from None
    if not math.isfinite(n) or not low <= n <= high:
        raise BadInput(f'{label} must be between {low:g} and {high:g}.')
    return n


def site(source):
    """(lat, lon, years)"""
    return (
        number(source, 'lat', 'Latitude', -90, 90),
        number(source, 'lon', 'Longitude', -180, 180),
        int(number(source, 'years', 'Years of wind data', 1, 5, default=3)),
    )


def json_body():
    body = request.get_json(force=True, silent=True)
    if not isinstance(body, dict):
        raise BadInput('The request is not valid JSON.')
    return body


def layout(body, key='layout'):
    points = body.get(key)
    if not isinstance(points, list) or not points:
        raise BadInput('The layout must have at least one turbine.')
    if len(points) > MAX_TURBINES:
        raise BadInput(f'The layout is limited to {MAX_TURBINES} turbines.')
    if not all(isinstance(p, dict) for p in points):
        raise BadInput('Each turbine needs an x and a y position.')
    out = [
        {axis: number(p, axis, f'Turbine {i} {axis} position', -MAX_OFFSET_M, MAX_OFFSET_M) for axis in ('x', 'y')}
        for i, p in enumerate(points)
    ]
    for i, a in enumerate(out):
        for j in range(i):
            if math.hypot(a['x'] - out[j]['x'], a['y'] - out[j]['y']) < 1:
                raise BadInput(f'Turbines {j} and {i} are in the same place. Move one of them.')
    return out


def wake_model(body):
    model = body.get('wakeModel', DEFAULT_WAKE_MODEL)
    if not isinstance(model, str) or model not in WAKE_MODELS:
        raise BadInput('Unknown wake model.')
    return model


def wakes(body):
    """What the wake models need to know about the site."""
    at_sea = body.get('atSea', False)
    if not isinstance(at_sea, bool):
        raise BadInput('At sea must be true or false.')
    return {'ti': number(body, 'ti', 'Turbulence intensity', 0.01, 0.5, default=0.10), 'at_sea': at_sea}


def turbine(spec):
    """Checks a turbine selection and returns it unchanged."""
    if not isinstance(spec, dict):
        raise BadInput('Choose a turbine first.')
    kind = spec.get('kind')
    if kind == 'preset':
        if not isinstance(spec.get('name'), str) or spec['name'] not in PRESETS:
            raise BadInput('Unknown turbine.')
        return spec
    params = spec.get('params')
    if kind not in ('customParametric', 'customTable') or not isinstance(params, dict):
        raise BadInput('Unknown turbine.')

    diameter = number(params, 'rotorDiameterM', 'Rotor diameter', 1, 400)
    hub = number(params, 'hubHeightM', 'Hub height', 1, 400)
    if hub <= diameter / 2:
        raise BadInput('Hub height must be more than half the rotor diameter, or the blades would hit the ground.')

    if kind == 'customParametric':
        rated = number(params, 'ratedKw', 'Rated power', 0.1, 50_000)
        cut_in = number(params, 'cutInMs', 'Cut-in speed', 0, 50)
        cut_out = number(params, 'cutOutMs', 'Cut-out speed', 0, 30)
        if not cut_in < cut_out:
            raise BadInput('The cut-out speed must be above the cut-in speed.')
        # 30% of the wind's energy at cut-out: less than any turbine can take.
        if rated * 1000 > 0.3 * 0.5 * 1.225 * math.pi / 4 * diameter ** 2 * cut_out ** 3:
            raise BadInput('This rotor is too small to reach the rated power before cut-out.')
        return spec

    ws = _column(params, 'ws', 'Wind speed', 0, 100)
    power = _column(params, 'powerKw', 'Power', 0, 50_000)
    columns = [ws, power]
    if params.get('ct'):
        columns.append(_column(params, 'ct', 'Ct', 0, 1.5))
    if len({len(c) for c in columns}) != 1:
        raise BadInput('Every row of the power table needs the same columns.')
    if any(b <= a for a, b in zip(ws, ws[1:])):
        raise BadInput('Wind speeds in the power table must increase from row to row.')
    if max(power) <= 0:
        raise BadInput('The power table needs at least one row with power above zero.')
    return spec


def _column(params, key, label, low, high):
    values = params.get(key)
    if not isinstance(values, list) or not 2 <= len(values) <= MAX_TABLE_ROWS:
        raise BadInput(f'The power table needs 2 to {MAX_TABLE_ROWS} rows.')
    return [_number(v, f'{label} (row {i})', low, high) for i, v in enumerate(values, 1)]


def boundary(body):
    """The drawn site as an array of corners in metres, or None for open land."""
    points = body.get('boundary')
    if points is None:
        return None
    if not isinstance(points, list) or not 3 <= len(points) <= MAX_CORNERS or not all(isinstance(p, dict) for p in points):
        raise BadInput(f'The site needs 3 to {MAX_CORNERS} corners.')
    corners = np.array([
        [number(p, axis, f'Corner {i} {axis} position', -MAX_OFFSET_M, MAX_OFFSET_M) for axis in ('x', 'y')]
        for i, p in enumerate(points, 1)
    ])
    if _crosses_itself(corners):
        raise BadInput('The site outline crosses itself. Enter the corners in order around the edge.')
    area = polygon_area(corners)
    if area < 1:
        raise BadInput("The site corners don't enclose an area.")
    if area > MAX_SITE_M2:
        raise BadInput(f'The site is limited to {MAX_SITE_M2 / 1e6:g} km².')
    return corners


def _crosses_itself(corners):
    def side(a, b, c):
        return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])

    n = len(corners)
    edges = [(corners[i], corners[(i + 1) % n]) for i in range(n)]
    for i in range(n):
        for j in range(i + 2, n):
            if i == 0 and j == n - 1:
                continue  # neighbours share a corner
            (a, b), (c, d) = edges[i], edges[j]
            if side(a, b, c) * side(a, b, d) < 0 and side(c, d, a) * side(c, d, b) < 0:
                return True
    return False


def setback(body, spec):
    """Metres to keep around the turbines, sent in tip heights (hub plus blade)."""
    tips = number(body, 'setbackTips', 'Setback', 0, 10, default=1.1)
    return tips * (spec['hubHeightM'] + spec['rotorDiameterM'] / 2)
