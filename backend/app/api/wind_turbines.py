from flask import Blueprint, jsonify

from app.api import inputs
from app.services.wind_turbines import PRESETS, list_presets, get_preset_detail, build_turbine_from_spec
from app.services.pywake_calc import list_wake_models

bp = Blueprint('wind_turbines', __name__)


@bp.route('/turbines')
def turbines():
    return jsonify(list_presets())


@bp.route('/turbines/<name>')
def turbine_detail(name):
    if name not in PRESETS:
        return jsonify({'error': 'Unknown turbine.'}), 404
    return jsonify(get_preset_detail(name))


@bp.route('/wake-models')
def wake_models():
    return jsonify(list_wake_models())


@bp.route('/turbines/custom/preview', methods=['POST'])
def custom_turbine_preview():
    """Build a custom turbine (parametric or manual table) and return its
    spec + power/Ct curve. Nothing is stored here: saved turbines stay in the
    visitor's browser."""
    _wt, spec, curve = build_turbine_from_spec(inputs.turbine(inputs.json_body()))
    return jsonify({'spec': spec, 'curve': curve})
