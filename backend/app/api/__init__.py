from . import main, wind_resource, wind_turbines, wind_simulation, optimizer


def register_blueprints(app):
    for bp_module in (main, wind_resource, wind_turbines, wind_simulation, optimizer):
        app.register_blueprint(bp_module.bp)
