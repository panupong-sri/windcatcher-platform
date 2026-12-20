"""The farm optimizer. Each request does one short piece of work, so the page
can show progress, and stop."""
import numpy as np

from flask import Blueprint, jsonify

from app.api import inputs
from app.services import farm_optimizer
from app.services.wind_resource import get_wind_resource
from app.services.wind_turbines import build_turbine_from_spec

bp = Blueprint('optimizer', __name__)

IMPROVE_SECONDS = 4


class Case:
    """The checked inputs every request shares. Wind is loaded by `load`, after
    the rest of the request has been checked too."""

    def __init__(self, body):
        self.where = inputs.site(body)
        spec = inputs.turbine(body.get('turbine'))
        self.wake_model = inputs.wake_model(body)
        self.wakes = inputs.wakes(body)
        self.corners = inputs.boundary(body)
        self.wind_turbine, self.spec, _curve = build_turbine_from_spec(spec)
        self.setback = inputs.setback(body, self.spec)

    def load(self):
        lat, lon, years = self.where
        return get_wind_resource(lat, lon, self.spec['hubHeightM'], years=years)

    def farm(self, resource=None):
        return farm_optimizer.Farm(resource or self.load(), self.wind_turbine, self.wake_model, **self.wakes)


def _points(body, key='layout'):
    return np.array([[p['x'], p['y']] for p in inputs.layout(body, key)])


@bp.route('/optimize/turbine', methods=['POST'])
def turbine():
    """Every layout of one turbine model."""
    body = inputs.json_body()
    case = Case(body)
    target_mw = inputs.number(body, 'targetMw', 'Farm size', 0.1, 1000)
    resource = case.load()
    return jsonify(farm_optimizer.search(
        case.farm(resource), case.spec, resource['meanWindSpeed'], target_mw, case.setback, case.corners))


@bp.route('/optimize/limit', methods=['POST'])
def limit():
    """The most turbines of one model the drawn site holds under a wake loss limit."""
    body = inputs.json_body()
    case = Case(body)
    if case.corners is None:
        raise inputs.BadInput('Draw the site first. Open land has no limit.')
    most = inputs.number(body, 'lossLimit', 'Wake loss limit', 0.5, 30)
    found = farm_optimizer.most_under(case.farm(), most, case.setback, case.corners)
    return jsonify({**found, 'mw': round(found['count'] * case.spec['ratedKw'] / 1000, 3), 'ratedKw': case.spec['ratedKw']})


@bp.route('/optimize/spacing', methods=['POST'])
def spacing():
    """One layout with other spacings and angles."""
    body = inputs.json_body()
    case = Case(body)
    pattern = body.get('pattern')
    if not isinstance(pattern, str) or pattern not in farm_optimizer.PATTERNS:
        raise inputs.BadInput('Unknown layout type.')
    d = inputs.number(body, 'spacingD', 'Spacing', 3, 10)
    turn = inputs.number(body, 'turnDeg', 'Turn', 0, 360)
    count = int(inputs.number(body, 'count', 'Number of turbines', 2, inputs.MAX_TURBINES))
    return jsonify(farm_optimizer.around(case.farm(), pattern, d, turn, count, case.setback, case.corners))


@bp.route('/optimize/improve', methods=['POST'])
def improve():
    """A few seconds of moving single turbines. `home` is the layout it began with."""
    body = inputs.json_body()
    case = Case(body)
    now, home = _points(body), _points(body, 'home')
    if len(now) < 3:
        raise inputs.BadInput('Improving needs at least 3 turbines.')
    whole = body.get('wholeSite') is True and case.corners is not None
    outline = farm_optimizer.hull(home)
    if not whole and (len(outline) < 3 or farm_optimizer.polygon_area(outline) < case.spec['rotorDiameterM'] ** 2):
        raise inputs.BadInput('A single row has no room to move turbines without using more land.')
    round_no = int(inputs.number(body, 'round', 'Round', 0, 1000, default=0))
    return jsonify(farm_optimizer.improve(
        case.farm(), now, home, case.corners, case.setback, whole, round_no, IMPROVE_SECONDS))


@bp.route('/optimize/check', methods=['POST'])
def check():
    """One layout under all four wake models."""
    body = inputs.json_body()
    case = Case(body)
    xy = _points(body)
    return jsonify(farm_optimizer.check(case.load(), case.wind_turbine, xy=xy, **case.wakes))
