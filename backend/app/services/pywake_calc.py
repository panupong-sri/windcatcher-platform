"""PyWake orchestration: Site construction from a wind_resource.py summary,
the curated wake-deficit-model registry, and the shared simulate/flow-map
functions used by both the Single Turbine page (a 1-turbine layout) and the
Wind Farm Design page (an N-turbine layout).
"""
import base64

import numpy as np

from py_wake import NOJ, BastankhahGaussian, GCL, IEA37SimpleBastankhahGaussian
from py_wake.site import UniformWeibullSite
from py_wake.flow_map import HorizontalGrid, Points

WAKE_MODELS = {
    'NOJ': {
        'cls': NOJ, 'label': 'Jensen (NOJ)',
        'description': 'Classic top-hat wake expansion model — fast and simple; a solid default.',
    },
    'Bastankhah': {
        'cls': BastankhahGaussian, 'label': 'Bastankhah-Gaussian',
        'description': 'Gaussian wake deficit profile — deepest behind the hub, fading to the sides.',
    },
    'GCL': {
        'cls': GCL, 'label': 'Larsen (GCL)',
        'description': 'The Larsen wake model — another widely used industry engineering model.',
    },
    'IEA37Gaussian': {
        'cls': IEA37SimpleBastankhahGaussian, 'label': 'IEA37 Simple Gaussian',
        'description': 'Simplified Gaussian model from the IEA Task 37 benchmark studies.',
    },
}
DEFAULT_WAKE_MODEL = 'NOJ'
# How fast a Jensen wake widens: 0.075 is WAsP's value for land, and 0.05 the usual
# one at sea, where calmer air mixes wakes away more slowly (Duc et al. 2019,
# doi.org/10.5194/wes-4-287-2019). PyWake's own default is 0.1. The other
# models keep the constants they were published with.
JENSEN_DECAY = {'land': 0.075, 'sea': 0.05}

# Energy is added up degree by degree. Steps of 5 degrees would give some of the
# 16 wind sectors more weight than others. Charts show 5-degree bars.
WD = np.arange(360)
WD_STEP = 5
WS_MIN, WS_MAX, WS_STEP = 3, 25, 1


def list_wake_models():
    return [{'id': k, 'label': v['label'], 'description': v['description']} for k, v in WAKE_MODELS.items()]


def build_site(resource, ti=0.10):
    sectors = resource['sectors']
    p_wd = np.array([s['freqPct'] for s in sectors], dtype=float) / 100.0
    p_wd = p_wd / p_wd.sum()
    a = np.array([s['weibullA'] for s in sectors], dtype=float)
    k = np.array([s['weibullK'] for s in sectors], dtype=float)
    return UniformWeibullSite(p_wd=p_wd, a=a, k=k, ti=ti)


def build_wf_model(wake_model_id, site, wind_turbines, at_sea=False):
    if wake_model_id not in WAKE_MODELS:
        wake_model_id = DEFAULT_WAKE_MODEL
    options = {'k': JENSEN_DECAY['sea' if at_sea else 'land']} if wake_model_id == 'NOJ' else {}
    return WAKE_MODELS[wake_model_id]['cls'](site, wind_turbines, **options)


def annual_energy_gwh(resource, wind_turbine):
    """One turbine alone, without wakes. Same steps as run_simulation."""
    wf_model = build_wf_model(DEFAULT_WAKE_MODEL, build_site(resource), wind_turbine)
    sim_res = wf_model([0], [0], wd=WD, ws=np.arange(WS_MIN, WS_MAX + 1, WS_STEP),
                       Air_density=resource['airDensity'])
    return float(sim_res.aep().sum())


def _by_bar(per_degree):
    """Adds single degrees up to bars centred on 0, 5, 10..."""
    return np.roll(per_degree, WD_STEP // 2).reshape(-1, WD_STEP).sum(axis=1)


def run_simulation(resource, wind_turbine, layout, wake_model_id, ti=0.10, at_sea=False):
    """Full-sweep AEP and power table for a layout of one turbine type. `layout` is a list of {x, y} dicts (metres).
    Returns a JSON-serialisable dict."""
    site = build_site(resource, ti=ti)
    wf_model = build_wf_model(wake_model_id, site, wind_turbine, at_sea)

    x = np.array([p['x'] for p in layout], dtype=float)
    y = np.array([p['y'] for p in layout], dtype=float)

    wd = np.arange(0, 360, WD_STEP)
    ws = np.arange(WS_MIN, WS_MAX + 1, WS_STEP)
    rho = resource['airDensity']
    sim_res = wf_model(x, y, wd=WD, ws=ws, Air_density=rho)

    aep_with = sim_res.aep()
    aep_no_wake = sim_res.aep(with_wake_loss=False)
    farm_aep_gwh = float(aep_with.sum())
    farm_aep_no_wake_gwh = float(aep_no_wake.sum())
    wake_loss_pct = round(100 * (1 - farm_aep_gwh / farm_aep_no_wake_gwh), 2) if farm_aep_no_wake_gwh > 0 else 0.0

    per_turbine_aep = aep_with.sum(['wd', 'ws']).values
    per_turbine_aep_no_wake = aep_no_wake.sum(['wd', 'ws']).values
    per_turbine = [
        {
            'id': i, 'x': float(x[i]), 'y': float(y[i]),
            'aepGwh': round(float(per_turbine_aep[i]), 6),
            'aepNoWakeGwh': round(float(per_turbine_aep_no_wake[i]), 6),
            'wakeLossPct': round(100 * (1 - per_turbine_aep[i] / per_turbine_aep_no_wake[i]), 2)
            if per_turbine_aep_no_wake[i] > 0 else 0.0,
        }
        for i in range(len(x))
    ]

    aep_by_wd = _by_bar(aep_with.sum(['wt', 'ws']).values)
    lost_by_wd = np.maximum(_by_bar(aep_no_wake.sum(['wt', 'ws']).values) - aep_by_wd, 0)
    aep_by_ws = aep_with.sum(['wt', 'wd']).values

    # Power(wd, ws) per turbine, in kW, for the interactive heatmap.
    power_kw = sim_res.Power.values[:, ::WD_STEP] / 1000.0  # (wt, wd, ws)

    return {
        'farmAepGwh': round(farm_aep_gwh, 4),
        'farmAepNoWakeGwh': round(farm_aep_no_wake_gwh, 4),
        'wakeLossPct': wake_loss_pct,
        'perTurbine': per_turbine,
        'aepByWd': [{'wdDeg': float(w), 'aepGwh': round(float(v), 6), 'lostGwh': round(float(lost), 6)}
                    for w, v, lost in zip(wd, aep_by_wd, lost_by_wd)],
        'aepByWs': [{'wsMs': float(w), 'aepGwh': round(float(v), 6)} for w, v in zip(ws, aep_by_ws)],
        'powerHeatmap': {
            'wdDeg': wd.tolist(),
            'wsMs': ws.tolist(),
            'perTurbineKw': [np.round(power_kw[i], 2).tolist() for i in range(len(x))],
        },
        'wakeModel': wake_model_id,
        'turbineIntensity': ti,
    }


def _farm_power(sim_res, wind_turbine, ws, rho):
    """Power of the farm in one wind, with and without wakes, kW."""
    each = np.asarray(sim_res.Power.values).ravel() / 1000.0
    free = float(np.asarray(wind_turbine.power(float(ws), Air_density=rho)).ravel()[0]) / 1000.0
    return float(each.sum()), free * len(each)


def compute_flow_map(resource, wind_turbine, layout, wake_model_id, ws, wd, ti=0.10, at_sea=False, grid_n=200,
                     margin_m=None, height=None):
    """Horizontal wake slice at `height` metres (defaults to hub height,
    PyWake's own HorizontalGrid default when h=None)."""
    site = build_site(resource, ti=ti)
    wf_model = build_wf_model(wake_model_id, site, wind_turbine, at_sea)

    x = np.array([p['x'] for p in layout], dtype=float)
    y = np.array([p['y'] for p in layout], dtype=float)

    d = float(wind_turbine.diameter())
    margin = margin_m if margin_m is not None else max(3 * d, 300.0)
    x_grid = np.linspace(x.min() - margin, x.max() + margin, grid_n)
    y_grid = np.linspace(y.min() - margin, y.max() + margin, grid_n)

    sim_res = wf_model(x, y, wd=[float(wd)], ws=[float(ws)], Air_density=resource['airDensity'])
    flow_map = sim_res.flow_map(grid=HorizontalGrid(x=x_grid, y=y_grid, h=height))
    ws_eff = np.asarray(flow_map.WS_eff.values).squeeze()
    farm_kw, farm_free_kw = _farm_power(sim_res, wind_turbine, ws, resource['airDensity'])

    return {
        'xGrid': x_grid.round(1).tolist(),
        'yGrid': y_grid.round(1).tolist(),
        'wsEff': np.round(ws_eff, 3).tolist(),
        'turbines': [{'id': i, 'x': float(x[i]), 'y': float(y[i])} for i in range(len(x))],
        'farmPowerKw': round(farm_kw, 1),
        'wakeLossPct': round(100 * (1 - farm_kw / farm_free_kw), 2) if farm_free_kw > 0 else 0.0,
        'ws': ws, 'wd': wd, 'height': height if height is not None else float(wind_turbine.hub_height()),
    }


def compute_flow_volume(resource, wind_turbine, layout, wake_model_id, ws, wd, ti=0.10, at_sea=False,
                        max_horizontal_n=128, n_height=32, margin_m=None):
    """Full 3D effective-wind-speed volume for one (ws, wd) case — the data
    behind the 3D page's raymarched wake volume, flow streaks and section
    cuts (all sampled client-side from this one grid).

    The grid is axis-aligned in layout space (x=east, y=north, h=up), with
    square horizontal voxels. Values are shipped as the speed ratio
    WS_eff / ws quantised to uint8 (0 -> 0, 255 -> 1.0), base64-encoded, in
    x-fastest order: index = (iz * ny + iy) * nx + ix — exactly the memory
    layout of a WebGL Data3DTexture of size (nx, ny, nz), so the frontend
    uploads it as-is. ~0.2 s for a 16-turbine farm at 128x128x32."""
    site = build_site(resource, ti=ti)
    wf_model = build_wf_model(wake_model_id, site, wind_turbine, at_sea)

    x = np.array([p['x'] for p in layout], dtype=float)
    y = np.array([p['y'] for p in layout], dtype=float)
    d = float(wind_turbine.diameter())
    hub_h = float(wind_turbine.hub_height())

    margin = margin_m if margin_m is not None else max(3 * d, 300.0)
    x_min, x_max = float(x.min()) - margin, float(x.max()) + margin
    y_min, y_max = float(y.min()) - margin, float(y.max()) + margin
    voxel = max(x_max - x_min, y_max - y_min) / (max_horizontal_n - 1)
    nx = int(round((x_max - x_min) / voxel)) + 1
    ny = int(round((y_max - y_min) / voxel)) + 1
    # Wakes expand upward as they travel downstream; hub + 1 D comfortably
    # contains the expanded wake top for the farm spacings this tool allows.
    z_max = hub_h + d

    gx = np.linspace(x_min, x_max, nx)
    gy = np.linspace(y_min, y_max, ny)
    gz = np.linspace(0.0, z_max, n_height)
    Z, Y, X = np.meshgrid(gz, gy, gx, indexing='ij')  # (nz, ny, nx) -> x-fastest ravel

    sim_res = wf_model(x, y, wd=[float(wd)], ws=[float(ws)], Air_density=resource['airDensity'])
    flow_map = sim_res.flow_map(grid=Points(X.ravel(), Y.ravel(), Z.ravel()))
    ws_eff = np.asarray(flow_map.WS_eff.values).ravel()
    ratio = np.clip(ws_eff / float(ws), 0.0, 1.0)
    quantised = np.round(ratio * 255).astype(np.uint8)

    wt_ws_eff = np.asarray(sim_res.WS_eff.values).reshape(len(x))
    wt_power_kw = np.asarray(sim_res.Power.values).reshape(len(x)) / 1000.0
    farm_kw, farm_free_kw = _farm_power(sim_res, wind_turbine, ws, resource['airDensity'])

    return {
        'nx': nx, 'ny': ny, 'nz': n_height,
        'xMin': round(x_min, 2), 'xMax': round(x_max, 2),
        'yMin': round(y_min, 2), 'yMax': round(y_max, 2),
        'zMax': round(z_max, 2),
        'ratio': base64.b64encode(quantised.tobytes()).decode('ascii'),
        'minRatio': round(float(ratio.min()), 4),
        'turbines': [
            {'id': i, 'x': float(x[i]), 'y': float(y[i]),
             'wsEff': round(float(wt_ws_eff[i]), 3), 'powerKw': round(float(wt_power_kw[i]), 1)}
            for i in range(len(x))
        ],
        'freePowerKw': round(farm_free_kw / len(x), 1),
        'farmPowerKw': round(farm_kw, 1),
        'wakeLossPct': round(100 * (1 - farm_kw / farm_free_kw), 2) if farm_free_kw > 0 else 0.0,
        'ws': ws, 'wd': wd,
    }
