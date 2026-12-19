from flask import Blueprint, request, jsonify

from app.api import inputs
from app.services.wind_resource import get_wind_resource

bp = Blueprint('wind_resource', __name__)


@bp.route('/resource')
def resource():
    lat, lon, years = inputs.site(request.args)
    hub_height = inputs.number(request.args, 'hub_height', 'Hub height', 1, 400, default=100.0)
    res = jsonify(get_wind_resource(lat, lon, hub_height, years=years))
    # The years are fixed, so the answer never changes. Let Vercel's CDN keep it.
    res.headers['Cache-Control'] = 'public, max-age=3600, s-maxage=2592000'
    return res
