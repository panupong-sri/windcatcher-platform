"""The wind and the energy of a farm, or of one turbine, through the whole year,
from the real hours behind the Weibull fit."""
import numpy as np
import pandas as pd

from app.services.pywake_calc import annual_energy_gwh, build_site, build_wf_model
from app.services.wind_resource import N_SECTORS, get_wind_resource, hourly_wind, sector_of
from app.services.wind_turbines import PRESETS, build_turbine_from_spec

HOURS_PER_YEAR = 8760
DURATION_POINTS = 101
# Upper ends of the speed bands in the monthly wind rose, m/s.
SPEED_BANDS = [4, 8, 12]
TABLE_WS = np.arange(1, 35.5, 0.5)


def _solar_time(index, lon, first_year, last_year):
    """UTC moved to local solar time. The few hours pushed out of the first or
    last year go to the other end, so every year keeps all its hours."""
    t = index + pd.Timedelta(hours=round(lon / 15))
    start, end = pd.Timestamp(first_year, 1, 1), pd.Timestamp(last_year + 1, 1, 1)
    t = t.where(t < end, t - (end - start))
    return t.where(t >= start, t + (end - start))


def _rounded(values, digits):
    return [None if not np.isfinite(v) else round(float(v), digits) for v in values]


def _wind(df, years):
    """The wind itself: every day, and for each month its rose and average day."""
    ws, wd = df['ws'].to_numpy(), df['wd'].to_numpy()
    month, hour = df.index.month - 1, df.index.hour
    rose = np.zeros((12, N_SECTORS, len(SPEED_BANDS) + 1))
    np.add.at(rose, (month, sector_of(wd), np.digitize(ws, SPEED_BANDS)), 1)
    year_rose = 100 * rose.sum(axis=(0, 2)) / len(df)
    rose *= 100 / np.maximum(rose.sum(axis=(1, 2), keepdims=True), 1)

    by_hour = df['ws'].groupby([month, hour])
    every = pd.MultiIndex.from_product([range(12), range(24)])

    def table(values):
        return [_rounded(row, 2) for row in values.reindex(every).to_numpy().reshape(12, 24)]

    daily = []
    for year in years:
        days = pd.date_range(f'{year}-01-01', f'{year}-12-31')
        means = df[['ws', 'east', 'north']].groupby(df.index.normalize()).mean().reindex(days)
        daily.append({
            'ws': _rounded(means['ws'], 2),
            'wd': _rounded(np.degrees(np.arctan2(means['east'], means['north'])) % 360, 0),
        })
    return {
        'daily': daily,
        'speedBands': SPEED_BANDS,
        'rosePct': np.round(rose, 2).tolist(),
        'yearRosePct': np.round(year_rose, 2).tolist(),
        'hourWs': table(by_hour.mean()),
        'hourLowWs': table(by_hour.quantile(0.1)),
        'hourHighWs': table(by_hour.quantile(0.9)),
        'yearHourWs': _rounded(df['ws'].groupby(hour).mean().reindex(range(24)), 2),
    }


def _hourly_power(df, resource, wind_turbine, layout, wake_model, ti, at_sea):
    """Power of every turbine in every real hour, kW, with and without wakes.

    The wake model runs once for each degree and half m/s, and the hours are
    read from that table: many times faster than 26,000 separate cases."""
    x, y = (np.array([p[k] for p in layout], dtype=float) for k in ('x', 'y'))
    rho = resource['airDensity']
    farm = build_wf_model(wake_model, build_site(resource, ti=ti), wind_turbine, at_sea)
    table = farm(x, y, wd=np.arange(360), ws=TABLE_WS, Air_density=rho).Power.values / 1000
    alone = np.asarray(wind_turbine.power(TABLE_WS, Air_density=rho), dtype=float) / 1000

    ws = df['ws'].to_numpy()
    wd = np.round(df['wd'].to_numpy()).astype(int) % 360
    at = (ws - TABLE_WS[0]) / (TABLE_WS[1] - TABLE_WS[0])
    i = np.clip(np.floor(at).astype(int), 0, len(TABLE_WS) - 2)
    part = at - i
    inside = (ws >= TABLE_WS[0]) & (ws <= TABLE_WS[-1])
    kw = (table[:, wd, i] * (1 - part) + table[:, wd, i + 1] * part) * inside
    free = (alone[i] * (1 - part) + alone[i + 1] * part) * inside
    return kw, free


def _power(df, kw, free_kw, scale, years):
    """When one turbine, or the farm, makes its energy."""
    year, month, hour = df.index.year, df.index.month - 1, df.index.hour
    month_hour, count = np.zeros((12, 24)), np.zeros((12, 24))
    np.add.at(month_hour, (month, hour), kw * scale)
    np.add.at(count, (month, hour), 1)
    monthly = np.zeros((len(years), 12))
    np.add.at(monthly, (year - years[0], month), kw * scale / 1000)
    made, free = np.bincount(month, kw, 12), np.bincount(month, free_kw, 12)
    loss = np.where(free > 0, 100 * (1 - made / np.where(free > 0, free, 1)), 0)
    by_day = pd.Series(kw, index=df.index).groupby(df.index.normalize()).mean()
    return {
        'hourKw': np.round(month_hour / np.maximum(count, 1), 2).tolist(),
        'monthlyMwh': np.round(monthly, 3).tolist(),
        'lossPct': np.round(np.maximum(loss, 0), 2).tolist(),
        'dailyKw': [_rounded(by_day.reindex(pd.date_range(f'{y}-01-01', f'{y}-12-31')), 1) for y in years],
    }


def _compare(lat, lon, years, spec):
    entries = [(meta['label'], {'kind': 'preset', 'name': name}) for name, meta in PRESETS.items()]
    if spec['kind'] != 'preset':
        entries.append((spec.get('name') or 'Custom turbine', spec))
    out = []
    for label, entry in entries:
        wt, t, _curve = build_turbine_from_spec(entry)
        gwh = annual_energy_gwh(get_wind_resource(lat, lon, t['hubHeightM'], years=years), wt)
        out.append({
            'label': str(label), 'aepGwh': round(gwh, 4), 'ratedKw': t['ratedKw'], 'hubHeightM': t['hubHeightM'],
            'capacityFactorPct': round(100 * gwh * 1e6 / (t['ratedKw'] * HOURS_PER_YEAR), 2),
            'chosen': entry == {'kind': 'preset', 'name': spec.get('name')} if spec['kind'] == 'preset' else entry is spec,
        })
    return sorted(out, key=lambda r: -r['capacityFactorPct'])


def _duration(kw, ws, turbine):
    rated = turbine['ratedKw']
    stopped = kw <= 0.001 * rated
    full = kw >= 0.99 * rated
    storm = stopped & (ws > turbine['ratedMs'])

    def hours(mask):
        return round(float(mask.mean()) * HOURS_PER_YEAR)

    return {
        'powerKw': np.round(np.quantile(kw, np.linspace(1, 0, DURATION_POINTS)), 1).tolist(),
        'calmHours': hours(stopped & ~storm),
        'stormHours': hours(storm),
        'fullHours': hours(full),
        'partHours': hours(~stopped & ~full),
    }


def site_details(lat, lon, years, resource, spec, layout, wake_model, ti, at_sea, aep_gwh):
    """The whole period hour by hour, for the farm and each of its turbines.

    Energy and average hours are scaled so that an average year equals
    `aep_gwh`, the yearly energy of each turbine shown as the headline. Daily
    power and the duration curve are the plain hours: scaling could push them
    above rated power."""
    first, last = resource['dataYears']
    wt, turbine, _curve = build_turbine_from_spec(spec)
    df, _alpha, _rho = hourly_wind(lat, lon, resource['hubHeightM'], years=years)
    df.index = _solar_time(df.index, lon, first, last)
    angle = np.radians(df['wd'])
    df['east'], df['north'] = np.sin(angle), np.cos(angle)

    all_years = list(range(first, last + 1))
    kw, free = _hourly_power(df, resource, wt, layout, wake_model, ti, at_sea)
    hourly_mwh = kw.sum(axis=1) / 1000 / len(all_years)
    aep_mwh = np.asarray(aep_gwh, dtype=float) * 1000
    scale = np.where(hourly_mwh > 0, aep_mwh / np.where(hourly_mwh > 0, hourly_mwh, 1), 1.0)
    total, whole = kw.sum(axis=0), hourly_mwh.sum()
    farm_scale = aep_mwh.sum() / whole if whole > 0 else 1.0

    turbines = [_power(df, k, free, s, all_years) for k, s in zip(kw, scale)]
    farm = turbines[0] if len(kw) == 1 else _power(df, total, free * len(kw), farm_scale, all_years)
    out = {
        'years': all_years,
        'utcOffsetH': round(lon / 15),
        'energyScale': round(float(farm_scale), 4),
        'wind': _wind(df, all_years),
        'farm': farm,
        'turbines': turbines if len(kw) > 1 else [],
    }
    if len(kw) == 1:
        out['duration'] = _duration(kw[0], df['ws'].to_numpy(), turbine)
        out['comparison'] = _compare(lat, lon, years, spec)
    return out
