from flask import Blueprint, jsonify

bp = Blueprint('main', __name__)


@bp.route('/')
def index():
    return jsonify({'service': 'windcatcher-api', 'status': 'ok'})
