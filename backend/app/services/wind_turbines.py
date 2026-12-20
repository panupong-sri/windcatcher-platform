"""Turbine catalog (curated from PyWake's bundled example data — the ones
that install cleanly from PyPI, i.e. don't require git-lfs data files or
extra ML surrogate packages) plus a builder for user-defined custom
turbines, from headline specs or a pasted power table.
"""
import numpy as np

from py_wake.wind_turbines import WindTurbine
from py_wake.wind_turbines.power_ct_functions import AdditionalModel, DensityScale, PowerCtTabular

from app.services.wind_resource import STANDARD_DENSITY

_WS_SAMPLE = np.arange(0, 30.25, 0.25)

# Generic turbines: rated MW, rotor and hub in metres, IEC wind class. The rotors
# give about 230 W/m2 (large) and 330 W/m2 (small); the classes are our assumption.
GENERIC = {
    'GEN2L': (2, 106, 90, 'III'), 'GEN2S': (2, 88, 80, 'II'),
    'GEN4L': (4, 148, 110, 'III'), 'GEN4S': (4, 124, 95, 'II'),
    'GEN6L': (6, 182, 125, 'III'), 'GEN6S': (6, 152, 110, 'II'),
}


def _generic_meta(mw, diameter, _hub, wind_class):
    large = wind_class == 'III'
    return {
        'label': f'Generic {mw} MW, {"large" if large else "small"} rotor',
        'description': f'{diameter} m rotor, sized for {"weak" if large else "medium"} wind. A generic curve calculated by '
                       'PyWake, not a real product.',
        'windClass': wind_class,
    }


PRESETS = {
    'V80': {
        'label': 'Vestas V80 — 2.0 MW',
        'description': 'Onshore/offshore workhorse turbine (Horns Rev 1) — a good general-purpose default.',
        'windClass': 'I',
    },
    'V52': {
        'label': 'Vestas V52 — 850 kW',
        'description': 'Smaller onshore turbine — tighter spacing, lower wake footprint, good for small sites.',
        'windClass': 'I',
    },
    'IEA37': {
        'label': 'IEA 3.35 MW Reference (IEA Task 37)',
        'description': 'Benchmark turbine from the IEA Task 37 layout studies. Its simplified power curve gives too '
                       'little energy in weak wind; use the low-wind turbine for energy estimates.',
        'windClass': 'III',
        'recommend': False,
    },
    'LOWWIND': {
        'label': 'Low-wind 3.35 MW (generic)',
        'description': 'Large rotor for its power, as built for weak-wind sites. A generic curve calculated by PyWake, '
                       'not a real product.',
        'windClass': 'III',
    },
    'DTU10MW': {
        'label': 'DTU 10 MW Reference',
        'description': 'DTU’s large offshore reference turbine — big rotor, tall hub, utility-scale.',
        'windClass': 'I',
    },
    **{name: _generic_meta(*spec) for name, spec in GENERIC.items()},
}


def _generic(name, diameter, hub, kw):
    from py_wake.wind_turbines.generic_wind_turbines import GenericWindTurbine
    return GenericWindTurbine(name, diameter, hub, kw, turbulence_intensity=0.10, ws_cutin=3, ws_cutout=25)


def _low_wind():
    return _generic('Low-wind 3.35 MW', 130, 110, 3350)


def _preset_class(name):
    if name == 'V80':
        from py_wake.examples.data.hornsrev1 import V80
        return V80
    if name == 'V52':
        from py_wake.examples.data.v52 import V52
        return V52
    if name == 'IEA37':
        from py_wake.examples.data.iea37 import IEA37_WindTurbines
        return IEA37_WindTurbines
    if name == 'LOWWIND':
        return _low_wind
    if name == 'DTU10MW':
        from py_wake.examples.data.dtu10mw import DTU10MW
        return DTU10MW
    if name in GENERIC:
        mw, diameter, hub, _class = GENERIC[name]
        return lambda: _generic(PRESETS[name]['label'], diameter, hub, mw * 1000)
    raise KeyError(f'Unknown preset turbine "{name}"')


def build_preset_turbine(name):
    return _preset_class(name)()


def _curve_and_spec(wt, hub_height_override=None):
    ws = _WS_SAMPLE
    power_kw = np.asarray(wt.power(ws), dtype=float) / 1000.0
    ct = np.asarray(wt.ct(ws), dtype=float)

    rated_kw = float(power_kw.max())
    above_cut_in = np.where(power_kw > max(1.0, 0.001 * rated_kw))[0]
    cut_in_ws = float(ws[above_cut_in[0]]) if len(above_cut_in) else 0.0
    at_rated = np.where(power_kw >= rated_kw * 0.999)[0]
    rated_ws = float(ws[at_rated[0]]) if len(at_rated) else float(ws[-1])
    below_half_after_rated = np.where((power_kw < rated_kw * 0.5) & (ws > rated_ws))[0]
    cut_out_ws = float(ws[below_half_after_rated[0]]) if len(below_half_after_rated) else 25.0

    spec = {
        'ratedKw': round(rated_kw, 1),
        'rotorDiameterM': round(float(wt.diameter()), 1),
        'hubHeightM': round(float(hub_height_override or wt.hub_height()), 1),
        'cutInMs': round(cut_in_ws, 2),
        'ratedMs': round(rated_ws, 2),
        'cutOutMs': round(cut_out_ws, 2),
    }
    curve = {
        'ws': ws.round(2).tolist(),
        'powerKw': power_kw.round(2).tolist(),
        'ct': ct.round(4).tolist(),
    }
    return spec, curve


def get_preset_detail(name):
    wt = build_preset_turbine(name)
    spec, curve = _curve_and_spec(wt)
    meta = PRESETS[name]
    return {'name': name, 'label': meta['label'], 'description': meta['description'], 'spec': spec, 'curve': curve}


def list_presets():
    out = []
    for name in PRESETS:
        wt = build_preset_turbine(name)
        spec, _curve = _curve_and_spec(wt)
        out.append({'name': name, 'recommend': True, **PRESETS[name], 'spec': spec})
    return out


# Generic Ct shape (fraction of cut-in/rated/cut-out) used when the user
# only supplies a power curve, not a thrust curve — a typical modern
# pitch-regulated turbine: near-constant high Ct through region 2, tapering
# off as pitch control sheds thrust approaching rated, low Ct beyond.
_GENERIC_CT_WS_FRAC = [0.0, 0.05, 0.35, 0.75, 1.0, 1.15, 10.0]
_GENERIC_CT_VAL = [0.10, 0.80, 0.80, 0.70, 0.45, 0.15, 0.10]


def _generic_ct_curve(ws, cut_in, rated, cut_out):
    span = max(cut_out - cut_in, 1e-6)
    frac = np.clip((ws - cut_in) / span, 0, None)
    return np.interp(frac, _GENERIC_CT_WS_FRAC, _GENERIC_CT_VAL)


def build_parametric_turbine(name, rated_kw, rotor_diameter_m, hub_height_m, cut_in_ms, rated_ms, cut_out_ms):
    """Generate a smooth power curve from headline spec numbers: a cubic
    ramp through region 2 (cut-in -> rated), flat at rated power through
    cut-out, zero outside — the standard simplified turbine model."""
    ws = _WS_SAMPLE
    power_kw = np.zeros_like(ws)
    region2 = (ws >= cut_in_ms) & (ws < rated_ms)
    power_kw[region2] = rated_kw * ((ws[region2] - cut_in_ms) / (rated_ms - cut_in_ms)) ** 3
    region3 = (ws >= rated_ms) & (ws <= cut_out_ms)
    power_kw[region3] = rated_kw
    ct = _generic_ct_curve(ws, cut_in_ms, rated_ms, cut_out_ms)
    ct[ws < cut_in_ms] = 0.0
    ct[ws > cut_out_ms] = 0.0

    wt = WindTurbine(
        name=name or 'Custom turbine',
        diameter=rotor_diameter_m,
        hub_height=hub_height_m,
        powerCtFunction=PowerCtTabular(ws, power_kw, 'kW', ct),
    )
    spec = {
        'ratedKw': round(float(rated_kw), 1),
        'rotorDiameterM': round(float(rotor_diameter_m), 1),
        'hubHeightM': round(float(hub_height_m), 1),
        'cutInMs': round(float(cut_in_ms), 2),
        'ratedMs': round(float(rated_ms), 2),
        'cutOutMs': round(float(cut_out_ms), 2),
    }
    curve = {'ws': ws.round(2).tolist(), 'powerKw': power_kw.round(2).tolist(), 'ct': ct.round(4).tolist()}
    return wt, spec, curve


def build_table_turbine(name, rotor_diameter_m, hub_height_m, ws_table, power_kw_table, ct_table=None):
    """Manual ws -> power[, ct] table, e.g. pasted from a datasheet."""
    ws = np.asarray(ws_table, dtype=float)
    power_kw = np.asarray(power_kw_table, dtype=float)
    if ct_table:
        ct = np.asarray(ct_table, dtype=float)
    else:
        cut_in = float(ws[power_kw > 0][0]) if (power_kw > 0).any() else float(ws[0])
        rated_ws = float(ws[np.argmax(power_kw)])
        cut_out = float(ws[-1])
        ct = _generic_ct_curve(ws, cut_in, rated_ws, cut_out)

    wt = WindTurbine(
        name=name or 'Custom turbine',
        diameter=rotor_diameter_m,
        hub_height=hub_height_m,
        powerCtFunction=PowerCtTabular(ws, power_kw, 'kW', ct),
    )
    spec, curve = _curve_and_spec(wt, hub_height_override=hub_height_m)
    return wt, spec, curve


class AirDensity(AdditionalModel):
    """Power and thrust in air of another density, for pitch-controlled turbines:
    the curve is read at ws * (rho / 1.225)^(1/3), as in IEC 61400-12-1. At full
    power the blades pitch and density changes nothing, so the speed is kept
    there. That also leaves cut-out where it is."""

    def __init__(self, rated_ms):
        AdditionalModel.__init__(self, input_keys=['ws', 'Air_density'], optional_inputs=['Air_density'],
                                 output_keys=['power', 'ct'])
        self.rated_ms = rated_ms

    def __call__(self, f, ws, Air_density=None, **kwargs):
        ws = np.asarray(ws, dtype=float)
        if Air_density is not None:
            same = ws * (float(np.mean(Air_density)) / STANDARD_DENSITY) ** (1 / 3)
            ws = np.where(np.minimum(ws, same) >= self.rated_ms, ws, same)
        return np.asarray(f(ws, **kwargs))


def _use_air_density(wt, rated_ms):
    """Replaces PyWake's DensityScale, which also lowers rated power."""
    f = wt.powerCtFunction
    # A new list: PyWake shares its default one between turbines.
    f.model_lst = [m for m in f.model_lst if not isinstance(m, DensityScale)] + [AirDensity(rated_ms)]
    f.add_inputs([], ['Air_density'])


def build_turbine_from_spec(spec):
    """Turns a turbine from the browser (preset name or custom numbers) into a
    py_wake WindTurbine that accepts Air_density, plus its spec and curve in
    standard air."""
    wt, turbine_spec, curve = _build(spec)
    _use_air_density(wt, turbine_spec['ratedMs'])
    return wt, turbine_spec, curve


def _build(spec):
    kind = spec.get('kind')
    if kind == 'preset':
        wt = build_preset_turbine(spec['name'])
        turbine_spec, curve = _curve_and_spec(wt)
        return wt, turbine_spec, curve
    if kind == 'customParametric':
        p = spec['params']
        return build_parametric_turbine(
            spec.get('name', 'Custom turbine'),
            float(p['ratedKw']), float(p['rotorDiameterM']), float(p['hubHeightM']),
            float(p['cutInMs']), float(p['ratedMs']), float(p['cutOutMs']),
        )
    if kind == 'customTable':
        p = spec['params']
        return build_table_turbine(
            spec.get('name', 'Custom turbine'),
            float(p['rotorDiameterM']), float(p['hubHeightM']),
            p['ws'], p['powerKw'], p.get('ct'),
        )
    raise ValueError(f'Unknown turbine spec kind "{kind}"')
