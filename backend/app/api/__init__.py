from . import main, wind_resource, wind_turbines, wind_simulation


def register_blueprints(app):
    for bp_module in (main, wind_resource, wind_turbines, wind_simulation):
        app.register_blueprint(bp_module.bp)
