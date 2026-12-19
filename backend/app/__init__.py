import os
import tempfile

from flask import Flask, jsonify
from flask_cors import CORS
from werkzeug.exceptions import HTTPException

from app.config import config

# PyWake imports matplotlib, which wants a writable folder for its font cache.
# Vercel only allows writing to the temp folder.
if os.environ.get('VERCEL'):
    os.environ.setdefault('MPLCONFIGDIR', os.path.join(tempfile.gettempdir(), 'matplotlib'))


def create_app(env=None):
    if env is None:
        env = os.environ.get('FLASK_ENV', 'default')

    app = Flask(__name__)
    app.config.from_object(config.get(env, config['default']))
    CORS(app, origins=app.config['CORS_ORIGINS'])

    from app.api import register_blueprints
    register_blueprints(app)
    register_errors(app)
    return app


def register_errors(app):
    """Every error leaves as JSON with a message the page can show."""
    from app.api.inputs import BadInput
    from app.services.wind_resource import WeatherError

    @app.errorhandler(BadInput)
    def bad_input(e):
        return jsonify({'error': str(e)}), 400

    @app.errorhandler(WeatherError)
    def weather(e):
        return jsonify({'error': str(e)}), 503

    @app.errorhandler(HTTPException)
    def http(e):
        return jsonify({'error': e.description}), e.code

    @app.errorhandler(Exception)
    def unexpected(e):
        app.logger.exception('Unhandled error')
        return jsonify({'error': 'The calculation failed. Check the inputs and try again.'}), 500
