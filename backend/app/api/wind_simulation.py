import numpy as np

from flask import Blueprint, jsonify

from app.api import inputs
from app.services.farm_optimizer import land_used_km2
from app.services.wind_resource import get_wind_resource
from app.services.wind_turbines import build_turbine_from_spec
from app.services.pywake_calc import run_simulation, compute_flow_map, compute_flow_volume
from app.services.site_details import site_details

bp = Blueprint('wind_simulation', __name__)


def _read_farm():
    """Checks the request, then loads the wind. Returns the body and the
    arguments every calculation shares."""
    body = inputs.json_body()
    layout = inputs.layout(body)
    lat, lon, years = inputs.site(body)
    spec = inputs.turbine(body.get('turbine'))
    wake_model = inputs.wake_model(body)
    ti = inputs.number(body, 'ti', 'Turbulence intensity', 0.01, 0.5, default=0.10)

    wind_turbine, _spec, _curve = build_turbine_from_spec(spec)
    hub_height = float(spec.get('params', {}).get('hubHeightM') or wind_turbine.hub_height())

    def load():
        resource = get_wind_resource(lat, lon, hub_height, years=years)
        return (resource, wind_turbine, layout, wake_model), {'ti': ti}

    return body, load


def _wind(body):
    return {
        'ws': inputs.number(body, 'ws', 'Wind speed', 0.5, 50),
        'wd': inputs.number(body, 'wd', 'Wind direction', 0, 360),
    }


@bp.route('/simulate', methods=['POST'])
def simulate():
    body, load = _read_farm()
    setback = inputs.setback(body, build_turbine_from_spec(body['turbine'])[1])
    corners = inputs.boundary(body)
    args, options = load()
    result = run_simulation(*args, **options)
    result['resource'] = args[0]
    result['setbackM'] = round(setback, 1)
    result['landKm2'] = land_used_km2(np.array([[p['x'], p['y']] for p in args[2]]), setback, corners)
    if body.get('siteDetails') is True:
        lat, lon, years = inputs.site(body)
        result['siteDetails'] = site_details(
            lat, lon, years, args[0], body['turbine'], args[2], args[3], options['ti'],
            [t['aepGwh'] for t in result['perTurbine']])
    return jsonify(result)


@bp.route('/flow-map', methods=['POST'])
def flow_map():
    body, load = _read_farm()
    wind = _wind(body)
    height = None if body.get('height') is None else inputs.number(body, 'height', 'Height', 0, 1000)
    args, options = load()
    return jsonify(compute_flow_map(*args, **wind, **options, height=height))


@bp.route('/flow-volume', methods=['POST'])
def flow_volume():
    body, load = _read_farm()
    wind = _wind(body)
    args, options = load()
    return jsonify(compute_flow_volume(*args, **wind, **options))
